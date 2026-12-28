"""Private FFmpeg branding: bounded binary inputs, fixed filter graph, no external resources."""
import hashlib
import json
import math
import re
import socket
import struct
import subprocess
import tempfile
import textwrap
import unicodedata
from pathlib import Path
from b3_media import MIB, VIDEO_MAX, ReviewRequired, integer_header, receive, run, inspect, deliver

LOGO_MAX = 2 * MIB
META_MAX = 2048
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
PNG = b'\x89PNG\r\n\x1a\n'
SCALE = 'scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1'

def unique_json(pairs):
    result = {}
    for k, v in pairs:
        if k in result:
            raise ReviewRequired('BRAND_FIELDS')
        result[k] = v
    return result

def get_input(handler, name, path, length):
    vals = handler.headers.get_all(name, [])
    if len(vals) != 1 or not re.fullmatch(r'[a-f0-9]{64}', vals[0]):
        raise ReviewRequired('BRAND_INTEGRITY')
    if receive(handler, path, length) != vals[0]:
        raise ReviewRequired('BRAND_INTEGRITY')

def validate_png(path):
    raw = path.read_bytes()
    if len(raw) < 45 or not raw.startswith(PNG):
        raise ReviewRequired('LOGO_PNG')
    offset = 8
    seen = set()
    while offset + 12 <= len(raw):
        size, kind = struct.unpack('>I4s', raw[offset:offset+8])
        if size > LOGO_MAX or offset + size + 12 > len(raw):
            raise ReviewRequired('LOGO_PNG')
        if offset == 8:
            if kind != b'IHDR' or size != 13:
                raise ReviewRequired('LOGO_PNG')
            w, h = struct.unpack('>II', raw[offset+8:offset+16])
            if not 8 <= w <= 2048 or not 8 <= h <= 2048 or w*h > 2048*2048:
                raise ReviewRequired('LOGO_DIMENSIONS')
        elif kind == b'IHDR':
            raise ReviewRequired('LOGO_PNG')
        if kind in (b'acTL', b'fcTL', b'fdAT'):
            raise ReviewRequired('LOGO_ANIMATED')
        seen.add(kind)
        offset += size + 12
        if kind == b'IEND':
            if size or offset != len(raw) or b'IDAT' not in seen:
                raise ReviewRequired('LOGO_PNG')
            return w,h
    raise ReviewRequired('LOGO_PNG')

def validate_transparency(directory, width, height):
    # Only a single bounded frame of a previously validated local PNG may be decoded.
    data=subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-nostdin','-protocol_whitelist','file,pipe',
        '-threads','1','-f','png_pipe','-i','logo.png','-frames:v','1','-vf','format=rgba','-threads','1',
        '-f','rawvideo','pipe:1'],cwd=directory,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=20,check=True).stdout
    if len(data)!=width*height*4:
        raise ReviewRequired('LOGO_PNG')
    alpha=data[3::4]
    if 0 not in alpha or max(alpha)==0:
        raise ReviewRequired('LOGO_TRANSPARENCY_REQUIRED')

def lines(value, maximum, width, max_lines, required):
    if not isinstance(value, str):
        raise ReviewRequired('BRAND_TEXT')
    value = unicodedata.normalize('NFC', value)
    if len(value) > maximum or any(unicodedata.category(c).startswith('C') or c in '\r\n\t' for c in value):
        raise ReviewRequired('BRAND_TEXT')
    # The supported content languages are Spanish and English. Do not silently render
    # unsupported glyphs or bidi/formatting controls. Punctuation is literal in textfiles.
    if any(unicodedata.category(c).startswith('L') and 'LATIN' not in unicodedata.name(c,'') for c in value):
        raise ReviewRequired('BRAND_TEXT')
    value = ' '.join(value.split())
    if required and not value:
        raise ReviewRequired('BRAND_TEXT')
    rows = textwrap.wrap(value, width=width, break_long_words=True, break_on_hyphens=False)
    if len(rows) > max_lines:
        raise ReviewRequired('BRAND_TEXT')
    return '\n'.join(rows)

def text_filter(file, size, y, enable=''):
    # Never interpolate the content into a filtergraph. expansion=none disables %{...}.
    return "drawtext=fontfile="+FONT+":textfile="+file+":expansion=none:fontcolor=white:fontsize="+str(size)+":line_spacing=8:x=(w-tw)/2:y="+str(y)+enable

def probe_logo(handler, work):
    if not handler.authorized():
        return handler.reply(401, {'error':'UNAUTHORIZED'})
    try:
        if handler.headers.get('Transfer-Encoding') or handler.headers.get_content_type() != 'image/png':
            return handler.reply(415, {'error':'INVALID_MEDIA_TYPE'})
        length = integer_header(handler, 'Content-Length', LOGO_MAX)
        with tempfile.TemporaryDirectory(dir=work) as td:
            tmp=Path(td)
            get_input(handler,'X-D10-Logo-Sha256',tmp/'logo.png',length)
            w,h=validate_png(tmp/'logo.png')
            validate_transparency(tmp,w,h)
            return handler.reply(200, {'sha256':hashlib.sha256((tmp/'logo.png').read_bytes()).hexdigest(),'bytes':length,'width':w,'height':h})
    except (ReviewRequired, ValueError, struct.error, subprocess.CalledProcessError):
        return handler.reply(422, {'error':'INVALID_LOGO'})
    except subprocess.TimeoutExpired:
        return handler.reply(504, {'error':'PROCESSING_TIMEOUT'})
    except (BrokenPipeError, ConnectionResetError):
        pass
    except socket.timeout:
        try: handler.reply(408, {'error':'UPLOAD_TIMEOUT'})
        except OSError: pass
    except OSError:
        return handler.reply(500, {'error':'PROCESSING_FAILED'})

def handle(handler, work):
    if not handler.authorized():
        return handler.reply(401,{'error':'UNAUTHORIZED'})
    try:
        if handler.headers.get('Transfer-Encoding') or handler.headers.get_content_type()!='application/octet-stream':
            return handler.reply(415,{'error':'INVALID_MEDIA_TYPE'})
        length = integer_header(handler,'Content-Length',VIDEO_MAX+LOGO_MAX+META_MAX)
        logo_len = integer_header(handler,'X-D10-Logo-Bytes',LOGO_MAX,0)
        meta_len = integer_header(handler,'X-D10-Brand-Bytes',META_MAX)
        max_ms = integer_header(handler,'X-D10-Max-Ms',120000)
        video_len = length-logo_len-meta_len
        if not 0 < video_len <= VIDEO_MAX or not meta_len or not max_ms:
            raise ReviewRequired('INVALID_MEDIA_SIZE')
        cover = handler.path == '/brand-cover'
        with tempfile.TemporaryDirectory(dir=work) as td:
            tmp=Path(td)
            get_input(handler,'X-D10-Video-Sha256',tmp/'video.mp4',video_len)
            if logo_len:
                get_input(handler,'X-D10-Logo-Sha256',tmp/'logo.png',logo_len)
                w,h=validate_png(tmp/'logo.png')
                validate_transparency(tmp,w,h)
            elif handler.headers.get('X-D10-Logo-Sha256'):
                raise ReviewRequired('BRAND_INTEGRITY')
            get_input(handler,'X-D10-Brand-Sha256',tmp/'brand.json',meta_len)
            meta=json.loads((tmp/'brand.json').read_text(encoding='utf-8'),object_pairs_hook=unique_json)
            if not isinstance(meta,dict) or set(meta)!={'title','cta','endScreen'} or type(meta['endScreen']) is not bool:
                raise ReviewRequired('BRAND_FIELDS')
            end=meta['endScreen']
            if (cover and end) or (not cover and not logo_len and not end):
                raise ReviewRequired('BRAND_FIELDS')
            if (cover or not end) and meta['cta']!='':
                raise ReviewRequired('BRAND_FIELDS')
            if not cover and not end and meta['title']!='':
                raise ReviewRequired('BRAND_FIELDS')
            title=lines(meta['title'],56,14,4,cover or end)
            cta=lines(meta['cta'],90,21,5,end)
            duration,_,original=inspect(tmp,'video.mp4','mov','video')
            if duration*1000>max_ms or (end and duration<3):
                raise ReviewRequired('BRAND_DURATION')
            (tmp/'title.txt').write_text(title,encoding='utf-8')
            (tmp/'cta.txt').write_text(cta,encoding='utf-8')
            filters=[SCALE]
            if cover:
                filters+=['drawbox=x=24:y=752:w=672:h=454:color=0x142433@0.96:t=fill',
                          'drawbox=x=48:y=780:w=624:h=6:color=0xe3bc62:t=fill',
                          text_filter('title.txt',42,830)]
            elif end:
                # End panel uses the last 2 s (or half of clips shorter than 4 s).
                # Preserve the bottom subtitle area and the complete original audio/duration.
                start=duration-min(2,duration/2)
                enable=":enable='gte(t,"+format(start,'.6f')+")'"
                filters+=['drawbox=x=24:y=172:w=672:h=744:color=0x142433@0.98:t=fill'+enable,
                          'drawbox=x=48:y=194:w=624:h=6:color=0xe3bc62:t=fill'+enable,
                          text_filter('title.txt',42,265,enable),text_filter('cta.txt',30,580,enable)]
            base=['-hide_banner','-loglevel','error','-nostdin','-y','-filter_threads','1','-filter_complex_threads','1']
            source=['-protocol_whitelist','file','-threads','2','-f','mov','-i','video.mp4']
            if logo_len:
                source+=['-protocol_whitelist','file','-threads','1','-f','png_pipe','-i','logo.png']
                graph='[0:v:0]'+','.join(filters)+'[base];[1:v:0]scale=144:144:force_original_aspect_ratio=decrease,format=rgba[logo];[base][logo]overlay=x=40:y=48:eof_action=repeat:shortest=0,format=yuv420p[outv]'
            else:
                graph='[0:v:0]'+','.join(filters)+',format=yuv420p[outv]'
            common=base+source+['-filter_complex',graph,'-map','[outv]','-sn','-dn','-map_metadata','-1','-map_chapters','-1']
            if cover:
                run('ffmpeg',common+['-an','-frames:v','1','-threads','1','-q:v','3','cover.jpg'],tmp,35)
                return deliver(handler,tmp/'cover.jpg','image/jpeg',4*MIB)
            run('ffmpeg',common+['-map','0:a:0?','-c:v','libx264','-threads','2','-preset','veryfast','-crf','24',
                '-maxrate','3M','-bufsize','6M','-pix_fmt','yuv420p','-r','30','-c:a','aac','-b:a','96k','-ac','2',
                '-t',str(duration),'-movflags','+faststart','branded.mp4'],tmp,240)
            final,v,a=inspect(tmp,'branded.mp4','mov','video')
            if final*1000>max_ms or abs(final-duration)>0.12 or v.get('codec_name')!='h264' or (v['width'],v['height'])!=(720,1280) or bool(a)!=bool(original) or (a and a.get('codec_name')!='aac'):
                raise ReviewRequired('OUTPUT_REVIEW')
            return deliver(handler,tmp/'branded.mp4','video/mp4',VIDEO_MAX)
    except ReviewRequired as err:
        handler.reply(422,{'error':str(err)})
    except (ValueError, KeyError, TypeError, UnicodeError, subprocess.CalledProcessError, struct.error):
        handler.reply(422,{'error':'INVALID_OR_UNSUPPORTED_BRAND'})
    except subprocess.TimeoutExpired:
        handler.reply(504,{'error':'PROCESSING_TIMEOUT'})
    except (BrokenPipeError, ConnectionResetError):
        pass
    except socket.timeout:
        try: handler.reply(408,{'error':'UPLOAD_TIMEOUT'})
        except OSError: pass
    except OSError:
        handler.reply(500,{'error':'PROCESSING_FAILED'})
