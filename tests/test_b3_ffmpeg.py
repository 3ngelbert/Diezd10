"""Synthetic-only local tests of /render, /thumbnail and existing media routes."""
import hashlib
import json
import struct
import zlib
import http.client
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest

HERE=Path(__file__).resolve().parent.parent/'ops'/'b3'/'ffmpeg'
sys.path.insert(0,str(HERE))
TEST_TOKEN='fixture-not-a-real-credential-00000000'
os.environ['D10_MEDIA_TOKEN']=TEST_TOKEN
import server

sha=lambda b:hashlib.sha256(b).hexdigest()
def png_fixture(w=64,h=32,alpha_mode='transparent'):
    def chunk(kind, data):
        return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data)&0xffffffff)
    raw=b''.join(b'\x00'+b''.join(bytes((255,0,0,0 if alpha_mode=='empty' or (alpha_mode=='transparent' and (x==0 or y==0)) else 255)) for x in range(w)) for y in range(h))
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(raw))+chunk(b'IEND',b'')

class MediaB3(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=tempfile.TemporaryDirectory();server.WORK=cls.tmp.name
        os.environ['D10_B3_PRIVATE_MEDIA']='1'
        cls.http=server.HTTPServer(('127.0.0.1',0),server.Handler)
        cls.thread=threading.Thread(target=cls.http.serve_forever,daemon=True);cls.thread.start()
        d=Path(cls.tmp.name)
        for path,extra in [('video.mp4',['-f','lavfi','-i','sine=frequency=350:sample_rate=16000','-c:a','aac']),('mute.mp4',[])]:
            subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x180:rate=30',*extra,'-t','1.5','-threads','2','-c:v','libx264',str(d/path)],check=True)
        for path,secs in [('voice.wav','0.7'),('long.wav','2')]:
            subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','sine=frequency=550:sample_rate=16000','-t',secs,'-c:a','pcm_s16le',str(d/path)],check=True)
        subprocess.run(['ffmpeg','-loglevel','error','-i',str(d/'voice.wav'),'-c:a','libmp3lame',str(d/'voice.mp3')],check=True)
        cls.mp3=(d/'voice.mp3').read_bytes()
        subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=c=blue:s=320x180:r=30','-f','lavfi','-i','sine=frequency=350:sample_rate=16000','-c:a','aac','-t','5','-threads','2','-c:v','libx264',str(d/'brand.mp4')],check=True)
        cls.brand_video=(d/'brand.mp4').read_bytes();cls.logo=png_fixture()
        cls.video=(d/'video.mp4').read_bytes();cls.mute=(d/'mute.mp4').read_bytes();cls.voice=(d/'voice.wav').read_bytes();cls.long=(d/'long.wav').read_bytes()
        cls.captions=b'1\n00:00:00,000 --> 00:00:00,500\nHola\n'
    @classmethod
    def tearDownClass(cls):
        cls.http.shutdown();cls.http.server_close();cls.thread.join();cls.tmp.cleanup();os.environ.pop('D10_B3_PRIVATE_MEDIA',None)
    def post(self,path,payload,extra=None,auth=True):
        h={'Content-Type':{'/probe-audio':'audio/wav','/normalize-audio':'audio/mpeg'}.get(path,'application/octet-stream')}
        if auth:h['Authorization']='Bearer '+TEST_TOKEN
        h.update(extra or {})
        c=http.client.HTTPConnection('127.0.0.1',self.http.server_port,timeout=35)
        try:
            c.request('POST',path,body=payload,headers=h);r=c.getresponse();return r.status,r.getheader('Content-Type'),r.read()
        finally:c.close()
    def frame(self, video, voice=b'',cap=b'',mode='original',extra=None):
        head={'X-D10-Max-Ms':'3000','X-D10-Video-Sha256':sha(video),'X-D10-Audio-Mode':mode}
        if voice:head.update({'X-D10-Audio-Bytes':str(len(voice)),'X-D10-Audio-Sha256':sha(voice)})
        if cap:head['X-D10-Caption-Bytes']=str(len(cap))
        head.update(extra or {});return self.post('/render',video+voice+cap,head)
    def brand(self, path, video, logo=b'', meta=None, extra=None, auth=True):
        if meta is None:meta={'title':'','cta':'','endScreen':False}
        raw=json.dumps(meta,ensure_ascii=False).encode()
        head={'X-D10-Max-Ms':'6000','X-D10-Video-Sha256':sha(video),'X-D10-Brand-Bytes':str(len(raw)),'X-D10-Brand-Sha256':sha(raw)}
        if logo:head.update({'X-D10-Logo-Bytes':str(len(logo)),'X-D10-Logo-Sha256':sha(logo)})
        head.update(extra or {})
        return self.post(path,video+logo+raw,head,auth=auth)
    def test_probe_logo_before_storage(self):
        headers={'Content-Type':'image/png','X-D10-Logo-Sha256':sha(self.logo)}
        code,mime,data=self.post('/probe-logo',self.logo,headers)
        self.assertEqual((code,mime),(200,'application/json'))
        self.assertEqual(json.loads(data),{'sha256':sha(self.logo),'bytes':len(self.logo),'width':64,'height':32})
        self.assertEqual(self.post('/probe-logo',self.logo,headers,auth=False)[0],401)
        self.assertEqual(self.post('/probe-logo',self.logo,{**headers,'X-D10-Logo-Sha256':'0'*64})[0],422)
        for mode in ('opaque','empty'):
            logo=png_fixture(alpha_mode=mode)
            self.assertEqual(self.post('/probe-logo',logo,{**headers,'X-D10-Logo-Sha256':sha(logo)})[0],422)
        os.environ.pop('D10_B3_PRIVATE_MEDIA')
        try:self.assertEqual(self.post('/probe-logo',self.logo,headers)[0],404)
        finally:os.environ['D10_B3_PRIVATE_MEDIA']='1'
    def test_brand_logo_end_panel_and_audio(self):
        code,mime,data=self.brand('/brand',self.brand_video,self.logo,{'title':'Café Diezd10','cta':'Conoce más en la ficha','endScreen':True})
        self.assertEqual((code,mime,data[4:8]),(200,'video/mp4',b'ftyp'),data[:150])
        p=Path(self.tmp.name)/'brand-output.mp4';p.write_bytes(data)
        probed=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration:stream=codec_type,codec_name,width,height','-of','json',str(p)]))
        self.assertAlmostEqual(float(probed['format']['duration']),5,delta=.12)
        v=next(i for i in probed['streams'] if i['codec_type']=='video')
        self.assertEqual((v['width'],v['height'],v['codec_name']),(720,1280,'h264'))
        self.assertTrue(any(i['codec_type']=='audio' and i['codec_name']=='aac' for i in probed['streams']))
        def pixel(at,x,y):
            return subprocess.check_output(['ffmpeg','-v','error','-ss',str(at),'-i',str(p),'-frames:v','1','-vf',f'crop=2:2:{x}:{y},format=rgb24','-f','rawvideo','-'])
        red=pixel(1,60,60);self.assertGreater(red[0],180);self.assertLess(red[1],50)
        start=pixel(1,350,400);end=pixel(4,350,400);self.assertNotEqual(start[:3],end[:3])
    def test_brand_after_subtitle_render(self):
        code,_,rendered=self.frame(self.video,cap=self.captions)
        self.assertEqual(code,200,rendered[:150])
        code,mime,data=self.brand('/brand',rendered,self.logo,extra={'X-D10-Max-Ms':'1500'})
        self.assertEqual((code,mime,data[4:8]),(200,'video/mp4',b'ftyp'),data[:150])
        path=Path(self.tmp.name)/'subtitled-logo.mp4';path.write_bytes(data)
        probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,codec_name,width,height:format=duration','-of','json',str(path)]))
        self.assertAlmostEqual(float(probe['format']['duration']),1.5,delta=.12)
        self.assertTrue(any(i['codec_type']=='audio' and i['codec_name']=='aac' for i in probe['streams']))
        pixels=subprocess.check_output(['ffmpeg','-v','error','-ss','0.2','-i',str(path),'-frames:v','1','-vf','crop=2:2:60:60,format=rgb24','-f','rawvideo','-'])
        self.assertGreater(pixels[0],180);self.assertLess(pixels[1],50)
    def test_brand_cover_and_logo_only(self):
        code,mime,data=self.brand('/brand-cover',self.brand_video,self.logo,{'title':'Café 100%: D10','cta':'','endScreen':False})
        self.assertEqual((code,mime,data[:2]),(200,'image/jpeg',b'\xff\xd8'),data[:150])
        p=Path(self.tmp.name)/'cover.jpg';p.write_bytes(data)
        dim=subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',str(p)]).decode().strip()
        self.assertEqual(dim,'720,1280')
        self.assertEqual(self.brand('/brand',self.brand_video,self.logo)[0],200)
    def test_brand_rejects_untrusted_and_invalid(self):
        self.assertEqual(self.brand('/brand',self.brand_video,self.logo,auth=False)[0],401)
        self.assertIn(b'BRAND_INTEGRITY',self.brand('/brand',self.brand_video,self.logo,extra={'X-D10-Logo-Sha256':'0'*64})[2])
        self.assertIn(b'LOGO_PNG',self.brand('/brand',self.brand_video,b'<svg>invalid</svg>')[2])
        self.assertIn(b'LOGO_TRANSPARENCY_REQUIRED',self.brand('/brand',self.brand_video,png_fixture(alpha_mode='opaque'))[2])
        self.assertIn(b'LOGO_TRANSPARENCY_REQUIRED',self.brand('/brand',self.brand_video,png_fixture(alpha_mode='empty'))[2])
        self.assertIn(b'BRAND_TEXT',self.brand('/brand-cover',self.brand_video,self.logo,{'title':'A\nB','cta':'','endScreen':False})[2])
        self.assertIn(b'BRAND_DURATION',self.brand('/brand',self.video,self.logo,{'title':'D10','cta':'Visita','endScreen':True})[2])
        self.assertIn(b'BRAND_FIELDS',self.brand('/brand',self.brand_video)[2])
        os.environ.pop('D10_B3_PRIVATE_MEDIA')
        try:self.assertEqual(self.brand('/brand',self.brand_video,self.logo)[0],404)
        finally:os.environ['D10_B3_PRIVATE_MEDIA']='1'
    def test_existing_probe_extract_compress(self):
        self.assertEqual(self.post('/probe',self.video)[0],200)
        self.assertEqual(self.post('/extract-audio',self.video)[1],'audio/wav')
        self.assertEqual(self.post('/extract-audio',self.mute)[0],422)
        code,mime,data=self.post('/compress',self.video);self.assertEqual((code,mime,data[4:8]),(200,'video/mp4',b'ftyp'))
    def test_private_and_default_off(self):
        self.assertEqual(self.post('/probe-audio',self.voice,auth=False)[0],401)
        os.environ.pop('D10_B3_PRIVATE_MEDIA')
        try:self.assertEqual(self.post('/probe-audio',self.voice)[0],404)
        finally:os.environ['D10_B3_PRIVATE_MEDIA']='1'
    def test_audio_probe_and_thumbnail(self):
        code,mime,data=self.post('/probe-audio',self.voice);self.assertEqual(code,200);self.assertIn(sha(self.voice).encode(),data)
        code,mime,data=self.post('/thumbnail',self.video,{'X-D10-Max-Ms':'3000','X-D10-Video-Sha256':sha(self.video)})
        self.assertEqual((code,mime,data[:2]),(200,'image/jpeg',b'\xff\xd8'))
    def test_normalize_tts_mp3(self):
        h={'X-D10-Audio-Sha256':sha(self.mp3),'X-D10-Max-Ms':'1500'}
        code,mime,data=self.post('/normalize-audio',self.mp3,h);self.assertEqual((code,mime,data[:4]),(200,'audio/wav',b'RIFF'))
        code,_,meta=self.post('/probe-audio',data);self.assertEqual(code,200);self.assertIn(sha(data).encode(),meta)
        self.assertEqual(self.frame(self.video,data,mode='replace')[0],200)
        self.assertEqual(self.post('/normalize-audio',self.mp3,h,auth=False)[0],401)
        self.assertIn(b'AUDIO_INTEGRITY',self.post('/normalize-audio',self.mp3,{**h,'X-D10-Audio-Sha256':'0'*64})[2])
        self.assertIn(b'VOICE_TOO_LONG',self.post('/normalize-audio',self.mp3,{**h,'X-D10-Max-Ms':'400'})[2])
        self.assertEqual(self.post('/normalize-audio',b'not mp3',{**h,'X-D10-Audio-Sha256':sha(b'not mp3')})[0],422)
    def test_original_burn_in(self):
        code,mime,data=self.frame(self.video,cap=self.captions);self.assertEqual(code,200,data);self.assertEqual((mime,data[4:8]),('video/mp4',b'ftyp'))
    def test_replace_with_separate_alignment(self):
        code,_,data=self.frame(self.mute,self.voice,self.captions,'replace',{'X-D10-Aligned-Audio-Sha256':sha(self.voice)});self.assertEqual(code,200,data)
    def test_duck_has_background(self):
        code,_,data=self.frame(self.video,self.voice,mode='duck');self.assertEqual(code,200,data)
        self.assertIn(b'AUDIO_MODE',self.frame(self.mute,self.voice,mode='duck')[2])
    def test_reject_mismatch_and_overshoot(self):
        self.assertIn(b'NARRATION_ALIGNMENT_REQUIRED',self.frame(self.video,self.voice,self.captions,'replace')[2])
        self.assertIn(b'VOICE_TOO_LONG',self.frame(self.video,self.long,mode='replace')[2])
        self.assertIn(b'VIDEO_INTEGRITY',self.frame(self.video,extra={'X-D10-Video-Sha256':'0'*64})[2])
        self.assertIn(b'MEDIA_DURATION',self.frame(self.video,extra={'X-D10-Max-Ms':'1499'})[2])
        bad=self.captions.replace(b'00:00:00,500',b'00:00:09,500');self.assertIn(b'CAPTIONS_TIMING',self.frame(self.video,cap=bad)[2])

if __name__=='__main__':unittest.main(verbosity=2)
