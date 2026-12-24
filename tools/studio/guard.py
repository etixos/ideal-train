#!/usr/bin/env python3
"""Trusted, offline Mercantile design gate. Never run code from a proposed tree."""
import argparse,datetime,hashlib,json,os,pathlib,re,shlex,subprocess,sys
P=pathlib.Path
ROOT=P(__file__).resolve().parent
POLICY=json.loads((ROOT/'policy.json').read_bytes())
def git(*args):
    return subprocess.check_output(['git','--no-replace-objects',*args])
def tree(ref):
    out={}
    for entry in git('ls-tree','-rz','--full-tree',ref).split(b'\0'):
        if entry:
            meta,name=entry.split(b'\t',1)
            mode,kind,oid=meta.decode().split()
            out[os.fsdecode(name)]=(mode,oid)
    return out
assets=set('svg svgz png jpg jpeg gif webp heic avif bmp ico icns car pdf ttf otf woff woff2 storyboard xib nib colorset imageset css scss sass less styl jsx tsx vue svelte html htm webmanifest lottie xcassets icon sketch fig mp4 mov metal'.split())
ui=re.compile(rb"""SwiftUI|AppKit|UIKit|CoreGraphics|NS(?:Button|View|Color|Image|Font|Bezier|Window|Control)|UI(?:View|Color|Button|Image|Font|Kit)|\b(?:View|Shape|Path|ButtonStyle|ViewModifier|Button|TextField|Canvas|RoundedRectangle|Image|Font|Color|CGPath|NSViewRepresentable|Layout|ToggleStyle|LabelStyle|Text|Label|Picker|Toggle|List|NavigationStack|HStack|VStack|ZStack)\s*[<( {.:]|\.(?:foregroundStyle|font|padding|cornerRadius|shadow|transition|animation|background|buttonStyle|tint|frame|stroke|overlay|opacity|foregroundColor|clipShape)\b|#[a-f\d]{3,8}\b|<\s*(?:svg|html|path|style|button|form|input|div|span|table|img|canvas|select|script|body)\b|createElement|document\.|innerHTML|className|classList|React|render[A-Z]|setAttribute|style\.|strokeWidth|border-radius|font-size|box-shadow|\b(?:rgb|rgba|hsl|oklch)\(|@Composable|\.draw\(|QWidget|tkinter|\.systemName|systemImage:|systemName:""")
visual=re.compile(r'(^|[/_.-])(views?|controls?|screens?|components?|icons?|glyphs?|symbols?|themes?|appearance|design|typography|web|assets?|ui|pages?|layouts?|styles?|motion|tokens?|palette|colors?|fonts?|templates?|frontend|resources|artwork|mockups?)(?:[/_.-]|$)',re.I)
def reason(path,old,new):
    low=path.lower();ext=low.rsplit('.',1)[-1]
    if any(x and x[0] in ('120000','160000') for x in (old,new)):return 'link or submodule requires review'
    if ext in assets or '.xcassets/' in low or '.icon/' in low:return 'artwork, markup or styling'
    if low.endswith(('project.pbxproj','package.swift','package.json','package.resolved')):return 'build or dependency mapping'
    if ext in ('md','txt','rst','csv','log') and not visual.search(path):return None
    if visual.search(path):return 'interface source or resource'
    for entry in (old,new):
        if not entry:continue
        if int(git('cat-file','-s',entry[1]))>5000000:return 'oversized change'
        b=git('cat-file','blob',entry[1])
        if b'\0' in b or ui.search(b):return 'binary or UI-bearing source'
    return None
def digest(entry):
    if not entry:return 'absent'
    return entry[0]+':'+hashlib.sha256(git('cat-file','blob',entry[1])).hexdigest()
def granted(records,app,path,old,new):
    for r in records:
        if r['project']!=app or r['path']!=path:continue
        if r['owner']!='Alex' or not all(str(r.get(k,'')).strip() for k in ('id','variant','revision','evidence')):continue
        if r['decision']!='explicit release' or datetime.date.fromisoformat(r['until'])<datetime.date.today():continue
        if (r['before'],r['after'])==(digest(old),digest(new)):return True
    return False
def check(app,ref):
    base=POLICY['baseline'][app]
    before,after=tree(base),tree(ref)
    bad=0
    for path in sorted(set(before)|set(after)):
        old,new=before.get(path),after.get(path)
        if old==new:continue
        # Only bootstrapped tool files identical to the independently installed
        # checker are infrastructure. Never execute a candidate's checker.
        if path in ('tools/studio/guard.py','tools/studio/policy.json'):
            if new and new[0]=='100644' and git('cat-file','blob',new[1])==(ROOT/P(path).name).read_bytes():continue
            raise ValueError('untrusted Studio checker or policy change')
        if app=='mercantile-design-system' and path=='tools/studio/test_guard.py' and new and new[0]=='100644' and digest(new)==POLICY['fixture']:continue
        why=reason(path,old,new)
        if why and not granted(POLICY['releases'],app,path,old,new):
            bad+=1
            print('STOP',repr(path),why)
            if not any(e and e[0]=='160000' for e in (old,new)):
                print(' ',digest(old),'->',digest(new))
    if bad:raise ValueError(f'{bad} changed file(s) require Studio review. No approval inferred.')
    print('PASS',app,base[:10],git('rev-parse',ref+'^{tree}').decode().strip())
def identify():
    url=git('remote','get-url','origin').decode().strip()
    m=re.fullmatch(r'(?:https://github.com/|git@github.com:|ssh://git@github.com/)etixos/([\w-]+)(?:\.git)?/?',url)
    if not m or m[1] not in POLICY['baseline']:raise ValueError('unregistered origin')
    return m[1]
def install(app):
    if subprocess.run(['git','config','--get','core.hooksPath'],stdout=subprocess.DEVNULL).returncode!=1:raise ValueError('custom hooksPath, preserve existing hooks and integrate manually')
    folder=P(git('rev-parse','--git-common-dir').decode().strip()).resolve()/'hooks'
    folder.mkdir(exist_ok=True)
    snapshot=folder.parent/'mercantile-studio'/hashlib.sha256((ROOT/'guard.py').read_bytes()+(ROOT/'policy.json').read_bytes()).hexdigest()
    snapshot.mkdir(parents=True,exist_ok=True)
    for name in ('guard.py','policy.json'):
        target=snapshot/name
        src=(ROOT/name).read_bytes()
        if not target.exists():
            with target.open('xb') as stream:stream.write(src)
        if target.read_bytes()!=src:raise ValueError('installed policy differs')
    plan={}
    for name,mode in [('pre-commit','staged'),('pre-merge-commit','staged'),('pre-push','push')]:
        f=folder/name
        data='#!/bin/sh\nexec python3 -I '+shlex.quote(str(snapshot/'guard.py'))+' '+mode+' --project '+shlex.quote(app)+'\n'
        if f.is_symlink() or (f.exists() and f.read_text()!=data):raise ValueError(f'preserve existing hook {name}')
        plan[f]=data
    git('cat-file','-e',POLICY['baseline'][app]+'^{commit}')
    for f,data in plan.items():
        if not f.exists():
            with f.open('x') as out:out.write(data)
        f.chmod(0o755)
    print('Installed',app,folder)
def main():
    p=argparse.ArgumentParser()
    p.add_argument('action',choices=['install','staged','push','release','check'])
    p.add_argument('--project',choices=sorted(POLICY['baseline']))
    p.add_argument('--ref',default='HEAD')
    a=p.parse_args()
    app=a.project or identify()
    if a.action=='install':
        if app!=identify():raise ValueError('origin mismatch')
        install(app)
    elif a.action=='push':
        for line in sys.stdin:
            _,oid,_,_=line.split()
            if set(oid)!={'0'}:check(app,oid+'^{commit}')
    elif a.action=='staged':check(app,git('write-tree').decode().strip())
    else:
        if a.action=='release':
            if a.ref!='HEAD' or git('status','--porcelain','--untracked-files=all'):raise ValueError('release requires a clean HEAD')
        check(app,a.ref)
if __name__=='__main__':
    try:main()
    except Exception as e:
        print("I can't follow your rules. STOP:",e,file=sys.stderr);sys.exit(1)
