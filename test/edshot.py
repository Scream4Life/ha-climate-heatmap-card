# usage: python3 edshot.py <script.json>  — script: {"width":520,"dark":false,"steps":[["js","..."],["shot","file.png"],["print","expr"]]}
import asyncio, json, sys, http.server, threading, functools
from playwright.async_api import async_playwright
spec=json.load(open(sys.argv[1]))
H=functools.partial(http.server.SimpleHTTPRequestHandler, directory='.')
class Q(H.func):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory='.')); port=srv.server_address[1]
threading.Thread(target=srv.serve_forever,daemon=True).start()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        w=spec.get('width',520)
        pg=await b.new_page(viewport={'width':w+32,'height':900})
        logs=[]; pg.on('pageerror', lambda e: logs.append('ERR '+str(e))); pg.on('console', lambda m: m.type in ('error','warning') and logs.append(m.type+': '+m.text))
        await pg.goto(f'http://127.0.0.1:{port}/editor.html')
        await pg.wait_for_function('window.ready')
        await pg.evaluate(f'document.documentElement.style.setProperty("--w","{w}px")')
        for kind,arg in spec['steps']:
            if kind=='js': await pg.evaluate(f'(async()=>{{{arg}}})()'); await pg.wait_for_timeout(120)
            elif kind=='shot': await pg.screenshot(path=arg, full_page=True)
            elif kind=='print': print(json.dumps(await pg.evaluate(f'(async()=>{{return {arg}}})()'),ensure_ascii=False))
        for l in logs: print(l)
        await b.close()
asyncio.run(main())
