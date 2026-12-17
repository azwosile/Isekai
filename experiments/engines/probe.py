"""Run from experiments/engines after npm ci && npm run build. Requires playwright (Chromium) and Pillow."""
import io
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from PIL import Image
from playwright.sync_api import sync_playwright

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory='dist',**kwargs)
    def log_message(self,*args):
        pass

server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
results=[]
with sync_playwright() as p:
    browser=p.chromium.launch(args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    print('Chromium',browser.version)
    for name in ['three','canvas','babylon','playcanvas','pixi','phaser','konva','single',
                 'dual-canvas','dual-pixi','dual-phaser','dual-konva']:
        page=browser.new_page(viewport={'width':800,'height':450})
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: print(name,m.text[:300]) if m.type=='error' else None)
        try:
            page.goto(f'http://127.0.0.1:{server.server_port}/?id={name}')
            result=page.evaluate("Promise.race([window.result,new Promise((_,fail)=>setTimeout(()=>fail('timeout'),15000))])")
            cdp=page.context.new_cdp_session(page)
            cdp.send('HeapProfiler.collectGarbage')
            result['heapBytes']=cdp.send('Runtime.getHeapUsage')['usedSize']
            img=Image.open(io.BytesIO(page.locator('canvas:visible').first.screenshot())).convert('RGB')
            assert img.getpixel((img.width//2,img.height//2))!=img.getpixel((5,5)), 'empty center'
            if name.startswith('dual-') or name=='single':
                assert result['wrongFocus']==0 and result['resize'] and result['routed']==70
            assert not errors,errors
            results.append(result)
            print(result,flush=True)
        except Exception as e:
            print('FAILED',name,str(e)[:350],errors,flush=True)
        finally:
            page.close()
    browser.close()
server.shutdown()
assert len(results)==12
with open('dist/results.json','w') as f:
    json.dump(results,f,indent=2)
