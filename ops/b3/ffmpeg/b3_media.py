"""Private extension for the existing d10-ffmpeg container. Raw, length-bound binary inputs."""
import hashlib
import json
import math
import re
import shutil
import socket
import subprocess
import tempfile
import unicodedata
from pathlib import Path

MIB = 1024 * 1024
VIDEO_MAX = 100 * MIB
AUDIO_MAX = 12 * MIB
CAPTIONS_MAX = 512 * 1024

class ReviewRequired(Exception):
    pass

def integer_header(handler, name, maximum, default=None):
    values = handler.headers.get_all(name, [])
    if not values and default is not None:
        return default
    if len(values) != 1 or not re.fullmatch(r'[0-9]{1,10}', values[0]):
        raise ReviewRequired('INVALID_LENGTH')
    result = int(values[0])
    if not 0 <= result <= maximum:
        raise ReviewRequired('INVALID_LENGTH')
    return result

def receive(handler, path, length):
    h = hashlib.sha256()
    with path.open('wb') as out:
        while length:
            part = handler.rfile.read(min(length, 65536))
            if not part:
                raise ReviewRequired('INCOMPLETE_MEDIA')
            length -= len(part)
            h.update(part)
            out.write(part)
    return h.hexdigest()

def run(program, args, path, timeout):
    return subprocess.run([program, *args], cwd=path, stdout=subprocess.PIPE if program == 'ffprobe' else subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL, timeout=timeout, check=True).stdout

def inspect(directory, name, fmt, expected):
    data = json.loads(run('ffprobe', ['-v','error','-protocol_whitelist','file','-f',fmt,
        '-show_entries','format=duration:stream=codec_type,codec_name,width,height,duration,sample_aspect_ratio,sample_rate,channels:stream_disposition=attached_pic',
        '-of','json',name], directory, 20))
    streams = data['streams']
    durations = [float(data['format']['duration'])]
    for stream in streams:
        if stream.get('duration') not in (None, 'N/A'):
            durations.append(float(stream['duration']))
    if any(not math.isfinite(d) or d < 0 for d in durations) or not 0 < max(durations) <= 120:
        raise ReviewRequired('MEDIA_DURATION')
    videos = [s for s in streams if s.get('codec_type') == 'video']
    audios = [s for s in streams if s.get('codec_type') == 'audio']
    if expected == 'audio' and (videos or len(audios) != 1 or audios[0].get('codec_name') not in ('pcm_s16le','pcm_s24le','pcm_f32le')):
        raise ReviewRequired('AUDIO_FORMAT')
    if expected == 'mp3' and (videos or len(audios) != 1 or audios[0].get('codec_name') != 'mp3'):
        raise ReviewRequired('AUDIO_FORMAT')
    if expected == 'video' and (len(videos) != 1 or videos[0].get('disposition',{}).get('attached_pic') or
           not (1 <= videos[0].get('width',0) <= 4096 and 1 <= videos[0].get('height',0) <= 4096) or
           videos[0].get('sample_aspect_ratio') not in (None, 'N/A', '1:1')):
        raise ReviewRequired('VIDEO_FORMAT')
    return max(durations), (videos[0] if videos else None), (audios[0] if audios else None)

STAMP = r'(\d\d):(\d\d):(\d\d),(\d{3})'
INTERVAL = re.compile(r'^'+STAMP+r' --> '+STAMP+r'$')
def verify_srt(path, max_ms):
    raw = path.read_text(encoding='utf-8')
    if any(unicodedata.category(c)=='Cc' and c not in ('\n','\t') for c in raw) or '{' in raw or '}' in raw or re.search(r'(?i)&(?:lt|#|#x)', raw.replace('&lt;','')):
        raise ReviewRequired('CAPTIONS_FORMAT')
    prev = 0
    for i, cue in enumerate(raw.strip().split('\n\n'), 1):
        lines = cue.split('\n')
        if len(lines) < 3 or len(lines) > 50 or lines[0] != str(i) or not all(line.strip() for line in lines[2:]):
            raise ReviewRequired('CAPTIONS_FORMAT')
        match = INTERVAL.fullmatch(lines[1])
        if not match or i > 2000 or any('-->' in line for line in lines[2:]):
            raise ReviewRequired('CAPTIONS_FORMAT')
        h,m,s,ms,h2,m2,s2,ms2 = map(int,match.groups())
        start=((h*60+m)*60+s)*1000+ms; end=((h2*60+m2)*60+s2)*1000+ms2
        if max(m,s,m2,s2)>59 or not prev <= start < end <= max_ms:
            raise ReviewRequired('CAPTIONS_TIMING')
        prev=end

def deliver(handler, path, mime, size_limit):
    size = path.stat().st_size
    if not 0 < size <= size_limit:
        raise ReviewRequired('OUTPUT_SIZE')
    handler.send_response(200)
    handler.send_header('Content-Type',mime)
    handler.send_header('Content-Length',str(size))
    handler.send_header('Cache-Control','no-store')
    handler.end_headers()
    with path.open('rb') as source:
        shutil.copyfileobj(source,handler.wfile)

def handle(handler, work):
    if not handler.authorized():
        return handler.reply(401,{'error':'UNAUTHORIZED'})
    try:
        path = handler.path
        if handler.headers.get('Transfer-Encoding') or handler.headers.get_content_type() != ({'/probe-audio':'audio/wav','/normalize-audio':'audio/mpeg'}.get(path,'application/octet-stream')):
            return handler.reply(415,{'error':'INVALID_MEDIA_TYPE'})
        total = integer_header(handler,'Content-Length',VIDEO_MAX+AUDIO_MAX+CAPTIONS_MAX)
        audio = integer_header(handler,'X-D10-Audio-Bytes',AUDIO_MAX,0) if path=='/render' else 0
        caps = integer_header(handler,'X-D10-Caption-Bytes',CAPTIONS_MAX,0) if path=='/render' else 0
        if not 0 < total-audio-caps <= (AUDIO_MAX if path in ('/probe-audio','/normalize-audio') else VIDEO_MAX):
            return handler.reply(413,{'error':'INVALID_MEDIA_SIZE'})
        with tempfile.TemporaryDirectory(dir=work) as tmp:
            tmp=Path(tmp)
            if path=='/probe-audio':
                sha=receive(handler,tmp/'voice.wav',total)
                seconds,_,track=inspect(tmp,'voice.wav','wav','audio')
                return handler.reply(200,{'duration_seconds':seconds,'sha256':sha,'audio_codec':track['codec_name']})
            if path=='/normalize-audio':
                max_ms=integer_header(handler,'X-D10-Max-Ms',120000)
                expected=handler.headers.get('X-D10-Audio-Sha256','')
                if not max_ms or not re.fullmatch(r'[a-f0-9]{64}',expected) or receive(handler,tmp/'voice.mp3',total)!=expected:
                    raise ReviewRequired('AUDIO_INTEGRITY')
                inspect(tmp,'voice.mp3','mp3','mp3')
                # Decode only a local MP3, no URLs/metadata/video; the extra 0.1s makes overshoot detectable, not silently trimmed.
                run('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y','-protocol_whitelist','file','-f','mp3','-i','voice.mp3','-map','0:a:0','-vn','-sn','-dn','-map_metadata','-1','-map_chapters','-1','-ac','1','-ar','16000','-c:a','pcm_s16le','-threads','1','-t',str(max_ms/1000+0.1),'normalized.wav'],tmp,30)
                seconds,_,track=inspect(tmp,'normalized.wav','wav','audio')
                if seconds*1000>max_ms or track.get('sample_rate')!='16000' or track.get('channels')!=1:
                    raise ReviewRequired('VOICE_TOO_LONG')
                return deliver(handler,tmp/'normalized.wav','audio/wav',4*MIB)
            duration_limit=integer_header(handler,'X-D10-Max-Ms',120000)
            if not duration_limit:
                raise ReviewRequired('MEDIA_DURATION')
            expected=handler.headers.get('X-D10-Video-Sha256','')
            if not re.fullmatch(r'[a-f0-9]{64}',expected) or receive(handler,tmp/'video.mp4',total-audio-caps)!=expected:
                raise ReviewRequired('VIDEO_INTEGRITY')
            video_duration,_,original=inspect(tmp,'video.mp4','mov','video')
            if video_duration*1000 > duration_limit:
                raise ReviewRequired('MEDIA_DURATION')
            scale="scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1"
            base=['-hide_banner','-loglevel','error','-nostdin','-y','-filter_threads','1','-filter_complex_threads','1']
            source=['-protocol_whitelist','file','-threads','2','-f','mov','-i','video.mp4']
            if path=='/thumbnail':
                run('ffmpeg',base+source+['-map','0:v:0','-an','-sn','-vf',scale,'-frames:v','1','-threads','1','-map_metadata','-1','-q:v','4','thumb.jpg'],tmp,25)
                return deliver(handler,tmp/'thumb.jpg','image/jpeg',4*MIB)
            mode=handler.headers.get('X-D10-Audio-Mode','')
            if mode not in ('original','replace','duck') or (mode=='original')==bool(audio) or (mode=='duck' and not original):
                raise ReviewRequired('AUDIO_MODE')
            voice_duration=None
            if audio:
                voice_sha=handler.headers.get('X-D10-Audio-Sha256','')
                if not re.fullmatch(r'[a-f0-9]{64}',voice_sha) or receive(handler,tmp/'voice.wav',audio)!=voice_sha:
                    raise ReviewRequired('AUDIO_INTEGRITY')
                voice_duration,_,_=inspect(tmp,'voice.wav','wav','audio')
                if voice_duration>video_duration:
                    raise ReviewRequired('VOICE_TOO_LONG')
                source+=['-protocol_whitelist','file','-f','wav','-i','voice.wav']
            if caps:
                if audio and handler.headers.get('X-D10-Aligned-Audio-Sha256')!=voice_sha:
                    raise ReviewRequired('NARRATION_ALIGNMENT_REQUIRED')
                receive(handler,tmp/'captions.srt',caps)
                verify_srt(tmp/'captions.srt',math.floor((voice_duration if audio else video_duration)*1000))
                scale+=',subtitles=captions.srt'
            amap=['-map','0:a:0?']
            if mode=='replace':
                amap=['-map','1:a:0','-af','apad']
            elif mode=='duck':
                amap=['-filter_complex','[0:a:0]volume=0.20[bg];[1:a:0]apad[voice];[bg][voice]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95[outa]','-map','[outa]']
            args=base+source+['-map','0:v:0']+amap+['-vf',scale+',fps=30','-sn','-dn','-map_metadata','-1','-map_chapters','-1',
                '-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-preset','veryfast','-crf','24','-maxrate','3M','-bufsize','6M',
                '-c:a','aac','-b:a','96k','-ac','2','-t',str(video_duration),'-movflags','+faststart','rendered.mp4']
            run('ffmpeg',args,tmp,240)
            final,v,a=inspect(tmp,'rendered.mp4','mov','video')
            if final*1000>duration_limit or abs(final-video_duration)>0.12 or v.get('codec_name')!='h264' or (v['width'],v['height'])!=(720,1280) or ((audio or original) and (not a or a.get('codec_name')!='aac')):
                raise ReviewRequired('OUTPUT_REVIEW')
            return deliver(handler,tmp/'rendered.mp4','video/mp4',VIDEO_MAX)
    except ReviewRequired as err:
        handler.reply(422,{'error':str(err)})
    except (KeyError, TypeError, ValueError, subprocess.CalledProcessError):
        handler.reply(422,{'error':'INVALID_OR_UNSUPPORTED_MEDIA'})
    except subprocess.TimeoutExpired:
        handler.reply(504,{'error':'PROCESSING_TIMEOUT'})
    except (BrokenPipeError, ConnectionResetError):
        pass
    except socket.timeout:
        try: handler.reply(408,{'error':'UPLOAD_TIMEOUT'})
        except OSError: pass
    except OSError:
        handler.reply(500,{'error':'PROCESSING_FAILED'})
