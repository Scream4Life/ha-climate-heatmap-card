import asyncio, json, sys, http.server, threading, functools
from playwright.async_api import async_playwright
cfg=json.loads(sys.argv[1]); out=sys.argv[2]; width=int(sys.argv[3]) if len(sys.argv)>3 else 900; dark=len(sys.argv)>4 and sys.argv[4]=='dark'
H=functools.partial(http.server.SimpleHTTPRequestHandler, directory='.')
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); port=srv.server_address[1]
threading.Thread(target=srv.serve_forever,daemon=True).start()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg=await b.new_page(viewport={'width':width+32,'height':900})
        logs=[]; pg.on('console', lambda m: logs.append(m.text)); pg.on('pageerror', lambda e: logs.append('ERR '+str(e)))
        import os
        await pg.goto(f'http://127.0.0.1:{port}/index.html?lang='+os.environ.get('LANG_UI','de'))
        await pg.wait_for_function('window.ready')
        await pg.evaluate('([c,d,w])=>{document.documentElement.style.setProperty("--w",w+"px");render(c,d)}',[cfg,dark,width])
        await pg.wait_for_timeout(400)
        if len(sys.argv)>5: 
            await pg.evaluate(sys.argv[5]); await pg.wait_for_timeout(300)
        await pg.screenshot(path=out, full_page=True)
        print('\n'.join(logs))
        await b.close()
asyncio.run(main())
