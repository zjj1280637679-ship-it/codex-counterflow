"""Offline fixtures travel through the same projection as the panel. No user history."""
from pathlib import Path
import sys,json
wd=Path(__file__).resolve().parent
sys.path.insert(0,str(wd.parent/'plugins/gpt-counterflow/runtime'))
import journal,feed,pictures
thread='00000000-0000-4000-8000-000000000001'
def packet(items):
    rows=journal.project_items([journal.compact({'status':'completed',**i}) for i in items],
                               thread,feed.lines_for,lambda _:wd,False)
    return pictures.resolve(dict(state='ok',lines=rows))
def shell(cmd,out):
    return dict(type='CommandExecution',command=cmd,cwd=str(wd),aggregated_output=out,exit_code=0)
def diff(file,delta):
    return dict(type='FileChange',changes={file:{'type':'update','unified_diff':delta}})
def make_story():
    story=[]
    def add(item,hold):
        data=packet([item])
        assert data['lines']
        story.append([data['lines'],hold,data.get('previews')])
    doc=['# 岬角灯塔','> 一颗星亮起时，船就知道了方向。','天空仍是午后的蓝色。','- [x] 标出地平线','- [ ] 点亮灯塔']
    title='航标手记.md'
    add(shell('cat '+title,'\n'.join(doc)),540)
    add(diff(title,'@@ -3 +3 @@\n-天空仍是午后的蓝色。\n+天空染上了晚霞的颜色。\n@@ -5 +5 @@\n-- [ ] 点亮灯塔\n+- [x] 点亮灯塔'),540)
    add(diff(title,'@@ -5,0 +6 @@\n+海面留下最后一道金色。'),430)
    add(shell('rg -n lamp src','src/sky.ts:18:const lamp = horizon(0.58)\nsrc/sky.ts:24:draw(lamp.position)\nsrc/harbor.ts:7:export function lamp(hour: number) {'),680)
    add(shell('cat src/harbor.ts','export function lamp(hour: number) {\n  const on = hour > 20\n  return on ? "warm" : "unlit"\n}'),360)
    add(diff('src/harbor.ts','@@ -2 +2 @@\n-  const on = hour > 20\n+  const on = hour >= 18'),780)
    add(dict(type='ImageView',path=(wd/'daylight.jpg').as_uri()),1120)
    add(dict(type='ImageGeneration',saved_path=str(wd/'evening.jpg'),referenced_image_paths=[str(wd/'daylight.jpg')]),2050)
    add(shell('git diff','diff --git a/src/harbor.ts b/src/harbor.ts\n--- a/src/harbor.ts\n+++ b/src/harbor.ts\n@@ -2 +2 @@\n-  const on = hour > 20\n+  const on = hour >= 18'),1050)
    add(shell('pnpm test --run harbor','PASS  harbor.spec.ts\n灯塔已在 18:00 亮起。'),2150)
    assert story[6][2] and len(story[7][2])==2
    return story
if __name__=='__main__':
    print([i[0][0][:2] for i in make_story()])
