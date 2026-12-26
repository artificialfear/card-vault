"""End-to-end test: the real page talking to the real Code.gs (mocked Google). python3 tests/ui.py"""
import io,os,subprocess,time
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
D=os.path.dirname(os.path.abspath(__file__));os.makedirs(D+'/shots',exist_ok=True)
COL=['#a33','#3a3','#33a','#aa3','#a3a','#3aa']
im=Image.new('RGB',(3000,2800),'#777');d=ImageDraw.Draw(im)
for i,c in enumerate(COL):x,y=i%3*1000+90,i//3*1400+84;d.rectangle((x,y,x+819,y+1232),fill=c)
b=io.BytesIO();im.save(b,'JPEG');SHOT={'name':'six.jpg','mimeType':'image/jpeg','buffer':b.getvalue()}
srv=subprocess.Popen(['node',D+'/server.js']);time.sleep(1)
try:
  with sync_playwright() as p:
    br=p.chromium.launch();c=br.new_context(viewport={'width':390,'height':844});g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
    def rt(r):
      u=r.request.url
      if 'drive.google.com' in u:
        i=u.split('id=')[1].split('&')[0];r.fulfill(body=c.request.get('http://localhost:8123/photo/'+i).body(),content_type='image/jpeg')
      elif 'localhost' in u or u.startswith('blob:'):r.continue_()
      else:r.abort()
    c.route('**/*',rt)
    g.goto('http://localhost:8123/');g.fill('#gate','wrong');g.click('button:text-is("Open")');g.wait_for_selector('text=isn’t right')
    g.goto('about:blank');g.goto('http://localhost:8123/#code=test-code');g.wait_for_selector('.empty');assert g.url.endswith('?code=test-code')
    # the address bar link works on a second phone; a bare link explains itself
    c2=br.new_context();c2.route('**/fonts.g*/**',lambda r:r.abort());g2=c2.new_page();g2.goto(g.url);g2.wait_for_selector('.empty');c2.close()
    c3=br.new_context();c3.route('**/fonts.g*/**',lambda r:r.abort());g3=c3.new_page();g3.goto('http://localhost:8123/');g3.wait_for_selector('text=pass along the code');g3.fill('#gate',' '+g.url+'. ');g3.click('button:text-is("Open")');g3.wait_for_selector('.empty');c3.close()
    for bad in ('?code=test-code.','?code%3Dtest-code','#code=test-code%20','?x=1%23code=test-code'):
      c4=br.new_context();c4.route('**/fonts.g*/**',lambda r:r.abort());g4=c4.new_page();g4.goto('http://localhost:8123/'+bad);g4.wait_for_selector('.empty');c4.close()
    
    g.wait_for_selector('text=Add photos');g.click('text=Type one in');g.fill('#f-player','Temp');g.click('text=Save card');g.wait_for_selector('.tile')
    g.click('#more');g.click('text=Estimate values');g.fill('#key','k'*39);g.click('text=Save key');g.wait_for_selector('text=Add from photos')
    g.click('.tile');g.click('text=Fix something') if g.locator('text=Fix something').count() else g.click('text=Edit card');g.click('.foot >> text=Delete');g.wait_for_selector('.empty');g.wait_for_timeout(300)
    g.screenshot(path=D+'/shots/empty.png')
    g.set_input_files('.pick input >> nth=0',[SHOT]);g.wait_for_selector('text=6 cards added');g.click('.tabs >> text=Cards');assert g.locator('.tile').count()==6
    # each crop shows its own card, not its neighbour
    px=g.evaluate('''async()=>{const o={};for(const t of document.querySelectorAll('.tile')){const i=t.querySelector('img');await i.decode();const c=document.createElement('canvas');c.width=c.height=1;c.getContext('2d').drawImage(i,i.naturalWidth/2,i.naturalHeight/2,1,1,0,0,1,1);o[t.querySelector('strong').textContent]=[...c.getContext('2d').getImageData(0,0,1,1).data].slice(0,3).map(v=>v>110?'a':'3').join('')}return o}''')
    assert [px[f'Player {i+1}'] for i in range(6)]==[x[1:] for x in COL],px
    g.screenshot(path=D+'/shots/six.png')
    # full-screen card: swipe through all six, confirm each; the edit form comes back to the same card
    g.click('.tile >> nth=0');g.wait_for_selector('.info')
    for i in range(6):
      g.wait_for_selector(f'text="{i+1} of 6"');name=g.inner_text('.info h2')
      if i==0:
        g.click('text=Fix something');g.fill('#f-box','Box 1');g.click('text=Save card');g.wait_for_selector('.info');assert g.inner_text('.info h2')==name and '1 of 6' in g.inner_text('.vt');assert 'Box 1' in g.inner_text('.info')
      else:g.click('.ask >> text=Looks right')
      g.wait_for_function('!document.querySelector(".ask")')
      if i<5:g.click('[aria-label="Next card"]')
    g.screenshot(path=D+'/shots/card.png');g.click('.vt >> text=Close');g.wait_for_timeout(150)
    assert g.locator('.tile .dot').count()==0
    g.reload();g.wait_for_selector('.facts');g.click('.tabs >> text=Cards');g.wait_for_function('document.querySelectorAll(".tile").length==6');g.wait_for_timeout(500)
    # Back closes the card and stays in the app
    g.click('.tile >> nth=0');g.wait_for_selector('.info');g.go_back();g.wait_for_function('!document.querySelector("#dlg").open');assert g.locator('.tile').count()==6 and g.url.endswith('?code=test-code')
    g.fill('#q','12345678');assert g.locator('.tile').count()==1;g.click('.tile');g.click('text=Edit card');g.click('text=Fill in from photo');g.wait_for_function('document.querySelector("#f-player").value=="Player 2"');g.click('text=Cancel');g.click('.vt >> text=Close');g.wait_for_timeout(150);g.fill('#q','')
    g.click('.tabs >> text=Prices');g.fill('#sale1','40');g.fill('#sale2','60');g.click('text=Save value');g.wait_for_function('document.querySelector("#total").textContent=="$50"')
    g.click('.tabs >> text=Cards');g.click('.tile >> nth=0');g.click('text=Edit card');g.click('.foot >> text=Delete');g.wait_for_function('document.querySelectorAll(".tile").length==5');g.click('text=Undo');g.wait_for_function('document.querySelectorAll(".tile").length==6')
    # sport filter, then estimates that leave typed-in sales alone
    g.select_option('#sport','Baseball');assert g.locator('.tile').count()==1;assert '1 baseball card,' in g.inner_text('#sub');g.screenshot(path=D+'/shots/sport.png')
    g.click('#more');g.click('text=Estimate values');g.wait_for_selector('text=1 card estimated');assert '~$12' in g.inner_text('.tile')
    g.select_option('#sport','');assert g.inner_text('#total')=='$62',g.inner_text('#total');g.fill('#q','baseball');g.click('.tile');assert 'One sale' in g.inner_text('#dlg');g.screenshot(path=D+'/shots/est.png');g.click('.vt >> text=Close');g.wait_for_timeout(150);g.fill('#q','')
    g.click('.tabs >> text=Showcase');g.wait_for_selector('.facts');g.click('#more');g.click('text=Light mode');g.screenshot(path=D+'/shots/light.png')
    # offline: saved cards still show, saving says so
    c.route('**/api',lambda r:r.abort());g.reload();g.wait_for_selector('text=saved on this device');g.click('.tabs >> text=Cards');assert g.locator('.tile').count()==6
    # a fresh phone whose first request hangs recovers by itself; if all of them hang it says so and Try again works
    for hang in (1,3):
      c5=br.new_context(viewport={'width':390,'height':844});g5=c5.new_page();g5.on('pageerror',lambda e:errs.append(str(e)));k=[0,hang]
      def slow(r):
        k[0]+=1
        if k[0]>k[1]:r.continue_()
      c5.route('**/api',slow);c5.route('**/fonts.g*/**',lambda r:r.abort());g5.goto('http://localhost:8123/?code=test-code');g5.wait_for_selector('.wait');assert '$0' not in g5.inner_text('#top')
      if hang==1:g5.screenshot(path=D+'/shots/opening.png')
      if hang==3:g5.wait_for_selector('text=Try again');g5.screenshot(path=D+'/shots/stuck.png');g5.click('text=Try again')
      g5.wait_for_selector('.facts');assert g5.is_hidden('#note');c5.close()
    assert g.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errs,errs;print('ui test passed')
finally:srv.kill()
