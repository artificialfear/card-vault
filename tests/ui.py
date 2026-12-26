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
    g.click('text=Estimate values');g.fill('#key','k'*39);g.click('text=Save key');g.wait_for_selector('text=Add from photos')
    g.click('.tile');g.click('.foot >> text=Delete');g.wait_for_selector('.empty');g.wait_for_timeout(300)
    g.screenshot(path=D+'/shots/empty.png')
    g.set_input_files('.pick input >> nth=0',[SHOT]);g.wait_for_selector('text=6 cards added');assert g.locator('.tile').count()==6
    # each crop shows its own card, not its neighbour
    px=g.evaluate('''async()=>{const o={};for(const t of document.querySelectorAll('.tile')){const i=t.querySelector('img');await i.decode();const c=document.createElement('canvas');c.width=c.height=1;c.getContext('2d').drawImage(i,i.naturalWidth/2,i.naturalHeight/2,1,1,0,0,1,1);o[t.querySelector('strong').textContent]=[...c.getContext('2d').getImageData(0,0,1,1).data].slice(0,3).map(v=>v>110?'a':'3').join('')}return o}''')
    assert [px[f'Player {i+1}'] for i in range(6)]==[x[1:] for x in COL],px
    g.screenshot(path=D+'/shots/six.png')
    g.click('.tile >> nth=0');g.wait_for_selector('#cform')
    for i in range(6):
      name=g.input_value('#f-player')
      if i==0:g.fill('#f-box','Box 1')
      assert g.input_value('#f-box')=='Box 1';g.click('text=Save card')
      g.wait_for_function('n=>!document.querySelector("#dlg").open||document.querySelector("#f-player").value!==n',arg=name)
    assert g.locator('.flag').count()==0
    g.reload();g.wait_for_function('document.querySelectorAll(".tile").length==6');g.wait_for_timeout(500)
    g.fill('#q','12345678');assert g.locator('.tile').count()==1;g.click('.tile');g.click('.foot >> text=Edit');g.click('text=Fill in from photo');g.wait_for_function('document.querySelector("#f-player").value=="Player 2"');g.click('text=Cancel');g.fill('#q','')
    g.click('text=/Price check/');g.fill('#sale1','40');g.fill('#sale2','60');g.click('text=Save value');g.wait_for_function('document.querySelector("#total").textContent=="$50"')
    g.click('.tabs >> text=Cards');g.click('.tile >> nth=0');g.click('.foot >> text=Delete');g.wait_for_function('document.querySelectorAll(".tile").length==5');g.click('text=Undo');g.wait_for_function('document.querySelectorAll(".tile").length==6')
    # sport filter, then estimates that leave typed-in sales alone
    g.select_option('#sport','Baseball');assert g.locator('.tile').count()==1;assert '1 baseball card,' in g.inner_text('#sub');g.screenshot(path=D+'/shots/sport.png')
    g.click('text=Estimate values');g.wait_for_selector('text=1 card estimated');assert '~$5' in g.inner_text('.tile')
    g.select_option('#sport','');assert g.inner_text('#total')=='$62',g.inner_text('#total');g.fill('#q','baseball');g.click('.tile');assert 'One sale' in g.inner_text('#dlg');g.screenshot(path=D+'/shots/est.png');g.click('.foot >> text=Close');g.fill('#q','')
    g.click('#theme');g.screenshot(path=D+'/shots/dark.png')
    # offline: saved cards still show, saving says so
    c.route('**/api',lambda r:r.abort());g.reload();g.wait_for_selector('text=saved on this device');assert g.locator('.tile').count()==6
    assert g.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errs,errs;print('ui test passed')
finally:srv.kill()
