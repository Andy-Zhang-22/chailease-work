import os,sys,math,time
D='../blender/crane.py'; os.environ.update(TOD='day',LV='0',OUT='work/crane'); src=open(D,encoding='utf8').read().split("\nJ = {}\n")[0]; exec(src)
import numpy as np
W,H=420,380; FW=105.; NF=48
def light(S):
    w=S.world; n=w.node_tree; a=np.load('work/env.npy'); im=bpy.data.images.new('e',2048,1024,float_buffer=True); im.pixels.foreach_set(np.concatenate([a,np.ones(a.shape[:2]+(1,),'f4')],2).ravel()); e=n.nodes.new('ShaderNodeTexEnvironment'); e.image=im; n.links.new(e.outputs[0],n.nodes['Background'].inputs[0]); n.nodes['Background'].inputs[1].default_value=.9
    s=bpy.data.objects['sun']; s.data.energy=3.2; s.data.color=(1,.95,.86); s.rotation_euler=(math.radians(50),0,math.radians(58)); S.camera.data.shift_y=(H/W)*.5-6/FW; S.view_settings.view_transform='Standard'; S.view_settings.look='None'
for f in range(int(os.environ.get('F0',0)),NF,int(os.environ.get('FS',1))):
    M={}; Mesh.all={}; ROT[0]=0; S=scene(); light(S); info={'hook':[],'bcn':[]}; a=2*math.pi*f/NF
    y=mat('cy',(.80,.36,.03),.45); g=mat('cw',(.42,.42,.40),.8); turn=196+24*math.sin(a); crane(0,0,-2,22,44,50+5*math.sin(a+1),turn,y,g,info)
    t=math.radians(turn); an=math.radians(50+5*math.sin(a+1)); tip=Vector((math.cos(t),math.sin(t),0))*(2.8+.55+44*math.cos(an))+Vector((0,0,24.4+44*math.sin(an))); L=26+5*math.sin(a+2); st=mat('cable',(.05,.05,.055),.5)
    for b in (-.25,.25): bar(st,tip+Vector((b,0,0)),tip+Vector((b,0,-L)),.09)
    bar(mat('hook',(.95,.56,.05),.5),tip-Vector((0,0,L)),tip-Vector((0,0,L+1.6)),.6); bar(g,tip-Vector((3,0,L+4)),tip-Vector((-3,0,L+4)),.5)
    for b in (-2.6,2.6): bar(st,tip-Vector((0,0,L+1.4)),tip-Vector((b,0,L+3.6)),.06)
    for m,q in Mesh.all.items(): me=bpy.data.meshes.new(m); me.from_pydata(q.v,[],q.f); o=bpy.data.objects.new(m,me); S.collection.objects.link(o); me.materials.append(q.m)
    S.render.filepath='work/crane/%03d.png'%f; bpy.ops.render.render(write_still=True)
