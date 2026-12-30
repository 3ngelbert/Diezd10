import os, hmac, json, math, shutil, subprocess, tempfile, socket, hashlib
from decimal import Decimal, InvalidOperation
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from b3_media import handle as handle_b3
from b3_brand import handle as handle_brand, probe_logo

TOKEN = os.environ.get('D10_MEDIA_TOKEN', '')
WORK = os.environ.get('D10_WORK_DIR', '/work')
MAX_BYTES = 100 * 1024 * 1024
MAX_SECONDS = 120
if len(TOKEN) < 32:
    raise SystemExit('Set D10_MEDIA_TOKEN (at least 32 characters)')

class InvalidVideo(Exception): pass

class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(60)
    def log_message(self, fmt, *args):
        # Do not record request paths, headers or token values.
        pass
    def reply(self, status, payload):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)
    def authorized(self):
        return hmac.compare_digest(self.headers.get('Authorization', '').encode(), ('Bearer '+TOKEN).encode())
    def do_GET(self):
        if self.path != '/health':
            return self.reply(404, {'error':'NOT_FOUND'})
        self.reply(200, {'status':'ready','service':'d10-ffmpeg','version':'0.5.2','ffmpeg':bool(shutil.which('ffmpeg')),'ffprobe':bool(shutil.which('ffprobe'))})
    def inspect_or_extract(self):
        if not self.authorized():
            return self.reply(401, {'error':'UNAUTHORIZED'})
        if self.headers.get_content_type() not in ('video/mp4','video/quicktime','application/octet-stream') or self.headers.get('Transfer-Encoding'):
            return self.reply(415, {'error':'SEND_RAW_MP4_WITH_CONTENT_LENGTH'})
        lengths = self.headers.get_all('Content-Length', [])
        if len(lengths) != 1 or not lengths[0].isascii() or not lengths[0].isdigit():
            return self.reply(400, {'error':'INVALID_LENGTH'})
        try:
            length = int(lengths[0])
        except ValueError:
            return self.reply(400, {'error':'INVALID_LENGTH'})
        if not 0 < length <= MAX_BYTES:
            return self.reply(413, {'error':'MAX_INPUT_100_MIB'})
        try:
            with tempfile.TemporaryDirectory(dir=WORK) as tmp:
                source = Path(tmp)/'input.mp4'
                digest = hashlib.sha256()
                with source.open('wb') as f:
                    remaining = length
                    while remaining:
                        chunk = self.rfile.read(min(remaining,65536))
                        if not chunk: raise InvalidVideo()
                        digest.update(chunk)
                        f.write(chunk)
                        remaining -= len(chunk)
                probe = subprocess.run(['ffprobe','-v','error','-protocol_whitelist','file','-f','mov','-show_entries','format=duration,format_name:stream=index,codec_type,codec_name,width,height,duration,avg_frame_rate,sample_rate,channels:stream_disposition=attached_pic:stream_side_data=rotation','-of','json',str(source)],capture_output=True,timeout=20,check=True)
                info = json.loads(probe.stdout)
                streams = info.get('streams',[])
                videos = [s for s in streams if s.get('codec_type')=='video' and not s.get('disposition',{}).get('attached_pic')]
                audios = [s for s in streams if s.get('codec_type')=='audio']
                if not videos: raise InvalidVideo()
                # Reject attached artwork as the first video: /compress maps 0:v:0.
                if next(s for s in streams if s.get('codec_type')=='video') != videos[0]: raise InvalidVideo()
                durations = [Decimal(str(info['format']['duration']))]
                for stream in videos + audios:
                    if stream.get('duration') not in (None,'N/A'):
                        durations.append(Decimal(str(stream['duration'])))
                if any(not d.is_finite() or d < 0 for d in durations): raise InvalidVideo()
                duration = max(durations)
                if duration <= 0: raise InvalidVideo()
                if duration > MAX_SECONDS:
                    return self.reply(422, {'error':'VIDEO_TOO_LONG','duration_seconds':float(duration),'max_seconds':MAX_SECONDS})
                for v in videos:
                    if not 1 <= v.get('width',0) <= 4096 or not 1 <= v.get('height',0) <= 4096: raise InvalidVideo()
                v=videos[0]
                rotation=next((x['rotation'] for x in v.get('side_data_list',[]) if 'rotation' in x),0)
                width,height=v['width'],v['height']
                display_width,display_height=(height,width) if abs(rotation)%180==90 else (width,height)
                metadata={'duration_seconds':float(duration),'file_size_bytes':length,'sha256':digest.hexdigest(),'format':info['format'].get('format_name'),'width_px':width,'height_px':height,'display_width_px':display_width,'display_height_px':display_height,'rotation_degrees':rotation,'fps_ratio':v.get('avg_frame_rate'),'video_codec':v.get('codec_name'),'has_audio':bool(audios),'audio_codec':audios[0].get('codec_name') if audios else None,'streams':streams}
                if self.path == '/probe':
                    return self.reply(200,metadata)
                if not audios:
                    return self.reply(422,{'error':'NO_AUDIO_STREAM'})
                output=Path(tmp)/'audio.wav'
                subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-nostdin','-y','-threads','2','-protocol_whitelist','file','-f','mov','-i',str(source),'-map','0:a:0','-vn','-sn','-dn','-map_metadata','-1','-map_chapters','-1','-ac','1','-ar','16000','-c:a','pcm_s16le','-t',str(MAX_SECONDS),str(output)],capture_output=True,timeout=90,check=True)
                size=output.stat().st_size
                if not 44 < size <= 4*1024*1024: raise InvalidVideo()
                self.send_response(200)
                self.send_header('Content-Type','audio/wav')
                self.send_header('Content-Disposition','attachment; filename="audio.wav"')
                self.send_header('Content-Length',str(size))
                self.send_header('Cache-Control','no-store')
                self.end_headers()
                with output.open('rb') as f: shutil.copyfileobj(f,self.wfile)
        except (InvalidVideo, InvalidOperation, ValueError, KeyError, TypeError, subprocess.CalledProcessError):
            self.reply(422, {'error':'INVALID_OR_UNSUPPORTED_VIDEO','max_seconds':MAX_SECONDS,'max_dimension':4096})
        except subprocess.TimeoutExpired:
            self.reply(504, {'error':'PROCESSING_TIMEOUT'})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except socket.timeout:
            try: self.reply(408, {'error':'UPLOAD_TIMEOUT'})
            except OSError: pass
        except OSError:
            self.reply(500, {'error':'PROCESSING_FAILED'})

    def do_POST(self):
        if self.path in ('/brand','/brand-cover','/probe-logo'):
            if os.environ.get('D10_B3_PRIVATE_MEDIA') != '1':
                return self.reply(404, {'error':'NOT_FOUND'})
            return probe_logo(self, WORK) if self.path == "/probe-logo" else handle_brand(self, WORK)
        if self.path in ('/probe-audio','/normalize-audio','/render','/thumbnail'):
            if os.environ.get('D10_B3_PRIVATE_MEDIA') != '1':
                return self.reply(404, {'error':'NOT_FOUND'})
            return handle_b3(self, WORK)
        if self.path in ('/probe','/extract-audio'):
            return self.inspect_or_extract()
        if self.path != '/compress':
            return self.reply(404, {'error':'NOT_FOUND'})
        if not self.authorized():
            return self.reply(401, {'error':'UNAUTHORIZED'})
        if self.headers.get_content_type() not in ('video/mp4','video/quicktime','application/octet-stream') or self.headers.get('Transfer-Encoding'):
            return self.reply(415, {'error':'SEND_RAW_MP4_WITH_CONTENT_LENGTH'})
        try:
            length = int(self.headers.get('Content-Length','0'))
        except ValueError:
            return self.reply(400, {'error':'INVALID_LENGTH'})
        if not 0 < length <= MAX_BYTES:
            return self.reply(413, {'error':'MAX_INPUT_100_MIB'})
        try:
            with tempfile.TemporaryDirectory(dir=WORK) as tmp:
                source = Path(tmp)/'input.mp4'
                output = Path(tmp)/'output.mp4'
                with source.open('wb') as f:
                    remaining = length
                    while remaining:
                        chunk = self.rfile.read(min(remaining, 65536))
                        if not chunk: raise InvalidVideo()
                        f.write(chunk)
                        remaining -= len(chunk)
                probe = subprocess.run(['ffprobe','-v','error','-protocol_whitelist','file','-f','mov','-show_entries','format=duration:stream=codec_type,width,height,duration','-of','json',str(source)],capture_output=True,timeout=20,check=True)
                info = json.loads(probe.stdout)
                duration = float(info['format']['duration'])
                videos = [s for s in info.get('streams',[]) if s.get('codec_type')=='video']
                if not videos or not math.isfinite(duration) or not 0 < duration <= MAX_SECONDS:
                    raise InvalidVideo()
                for stream in videos:
                    if not 1 <= stream.get('width',0) <= 4096 or not 1 <= stream.get('height',0) <= 4096:
                        raise InvalidVideo()
                # Fit in 1080x1920 without cropping or upscaling; preserve aspect ratio.
                scale = "scale=w='min(iw,1080)':h='min(ih,1920)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1,fps=30"
                subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-nostdin','-y','-filter_threads','1','-threads','2','-protocol_whitelist','file','-f','mov','-i',str(source),'-map','0:v:0','-map','0:a:0?','-map_metadata','-1','-map_chapters','-1','-vf',scale,'-c:v','libx264','-preset','veryfast','-crf','24','-maxrate','3M','-bufsize','6M','-threads','2','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k','-ac','2','-t',str(MAX_SECONDS),'-movflags','+faststart',str(output)],capture_output=True,timeout=240,check=True)
                size = output.stat().st_size
                if not 0 < size <= MAX_BYTES:
                    raise InvalidVideo()
                self.send_response(200)
                self.send_header('Content-Type','video/mp4')
                self.send_header('Content-Disposition','attachment; filename="optimized.mp4"')
                self.send_header('Content-Length',str(size))
                self.send_header('Cache-Control','no-store')
                self.end_headers()
                with output.open('rb') as f:
                    shutil.copyfileobj(f,self.wfile)
        except (InvalidVideo, ValueError, KeyError, TypeError, subprocess.CalledProcessError):
            self.reply(422, {'error':'INVALID_OR_UNSUPPORTED_VIDEO','max_seconds':MAX_SECONDS,'max_dimension':4096})
        except subprocess.TimeoutExpired:
            self.reply(504, {'error':'PROCESSING_TIMEOUT'})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except socket.timeout:
            try: self.reply(408, {'error':'UPLOAD_TIMEOUT'})
            except OSError: pass
        except OSError:
            self.reply(500, {'error':'PROCESSING_FAILED'})

if __name__ == '__main__':
    if not shutil.which('ffmpeg') or not shutil.which('ffprobe'):
        raise SystemExit('FFmpeg missing')
    print('D10 media API listening on port 8000',flush=True)
    HTTPServer(('0.0.0.0',8000),Handler).serve_forever()