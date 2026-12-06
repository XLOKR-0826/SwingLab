#!/usr/bin/env python3
"""Import existing sourced catalog and optional curated official product URLs. No secret stored."""
import json, pathlib, getpass, sys, time, subprocess
BASE='https://swinglab-store.king030826.workers.dev/'
ROOT=pathlib.Path(__file__).resolve().parent
BRANDS=dict(zip('타이틀리스트 테일러메이드 캘러웨이 PING SRIXON PXG 미즈노 젝시오 브리지스톤 클리브랜드 풋조이 볼빅 나이키 아디다스 ECCO 부쉬넬 보이스캐디 가민 말본'.split(),'titleist taylormade callaway ping srixon pxg mizuno xxio bridgestone cleveland footjoy volvik nike adidas ecco bushnell voicecaddie garmin malbon'.split()))
def main():
    key=getpass.getpass('STORE_ADMIN_KEY (화면에 표시되지 않음): ')
    if not key: raise SystemExit('Secret required')
    def post(action,brand,data):
        if '\n' in key or '\r' in key: raise ValueError('Invalid key')
        r=subprocess.run(['curl','-sS','--max-time','100','-X','POST',f'{BASE}?action={action}&brand={brand}','-H','Content-Type: application/json','-H','@-','--data-binary',json.dumps(data,ensure_ascii=False),'--write-out','\n%{http_code}'],input='Authorization: Bearer '+key+'\n',capture_output=True,text=True)
        if r.returncode: return {'error':r.stderr.strip()}
        body,_,status=r.stdout.rpartition('\n')
        try: result=json.loads(body)
        except ValueError: result={'detail':body[:500]}
        if status!='200': result['error']='HTTP '+status
        return result
    groups={}
    for p in json.loads((ROOT/'web/store-catalog.json').read_text())['products']:
        b=BRANDS.get(p['brand'])
        if b and p.get('source'):
            groups.setdefault(b,[]).append(dict(p,id=f"{b}:{p['type']}:{p['name']}",currency='KRW'))
    for b,ps in groups.items(): print(b,post('import',b,{'products':ps}))
    if len(sys.argv)>1:
        for b,urls in json.loads(pathlib.Path(sys.argv[1]).read_text()).items():
            if b not in BRANDS.values(): print('Unknown brand:',b); continue
            for i in range(0,len(urls),5):
                print(b,post('collect',b,{'urls':urls[i:i+5]})); time.sleep(2)
if __name__=='__main__': main()
