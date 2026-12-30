import os,sys,re,math,random
D='../blender'; os.environ.update(SC='city',TOD='day',FMT='d',NOPH='1'); HERE=D
exec(open(D+'/scene.py',encoding='utf8').read().split('# ── 主程式 ──')[0])
OUT='work/'; WHAT=sys.argv[1]
cd_=bpy.data.cameras.new('c'); cam=bpy.data.objects.new('c',cd_); S.collection.objects.link(cam); S.camera=cam; cam.location=(0,-20,0); cam.rotation_euler=(math.pi/2,0,0); cd_.lens=60; RX,RY={'num':(1000,520),'bal':(300,460),'flag':(1400,190),'crane':(360,300)}[WHAT]; SIZE=(RX,RY)
t=open(D+'/deco.py',encoding='utf8').read(); t=t[t.index('D_ = random'):t.index('# 場景：遠的拿掉')]; exec(t)
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; n=w.node_tree; im=bpy.data.images.new('e',2048,1024,float_buffer=True); a=np.load(OUT+'env.npy'); k_={'num':.72,'bal':.35}.get(WHAT,.2); a=(a*(1-k_)+a.mean(2,keepdims=True)*k_*np.array([1.06,1,.95],'f4'))*(1.45 if WHAT=='num' else 1.1); im.colorspace_settings.name='Non-Color'; im.pixels.foreach_set(np.concatenate([a,np.ones((1024,2048,1),'f4')],2).ravel()); im.update()
e=n.nodes.new('ShaderNodeTexEnvironment'); e.image=im; mp=n.nodes.new('ShaderNodeMapping'); tc=n.nodes.new('ShaderNodeTexCoord'); n.links.new(tc.outputs['Generated'],mp.inputs[0]); n.links.new(mp.outputs[0],e.inputs[0]); mp.inputs['Rotation'].default_value=(0,0,math.radians(90+75)); n.links.new(e.outputs[0],n.nodes['Background'].inputs[0]); n.nodes['Background'].inputs[1].default_value=1.0
l=bpy.data.lights.new('s','SUN'); l.energy=3.4; l.color=(1,.95,.86); l.angle=.01; so=bpy.data.objects.new('s',l); S.collection.objects.link(so); so.rotation_euler=(math.radians(50),0,math.radians(58))   # 太陽在右後上方，跟照片一樣
R_=S.render; R_.engine='CYCLES'; R_.film_transparent=True; R_.image_settings.file_format='PNG'; R_.image_settings.color_mode='RGBA'; R_.resolution_x,R_.resolution_y,R_.resolution_percentage=RX,RY,100; S.cycles.samples=int(os.environ.get('SPP','40')); S.cycles.use_denoising=True; S.view_settings.view_transform='Standard'; S.view_settings.look='None'; S.view_settings.exposure=0; S.view_settings.gamma=1; S.use_nodes=False
def out(name): R_.filepath=OUT+name; bpy.ops.render.render(write_still=True)
one=os.environ.get('ONE'); NF=48; FR=[int(one)] if one else range(NF)
def par(obs,name,p): q=bpy.data.objects.new(name,None); S.collection.objects.link(q); q.location=p; bpy.context.view_layer.update(); [setattr(o,'parent',q) or setattr(o,'matrix_parent_inverse',q.matrix_world.inverted()) for o in obs]; return q
if WHAT=='num':
    GOLD.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(1,.70,.22,1)
    # 鋁箔氣球：邊緣一圈壓合的皺褶、鼓起來
    s=2.25; G=[]
    for i,ch in enumerate('2027'):
        b=set(bpy.data.objects); o0=Vector(((i-1.5)*.80*s,.12*(i%2),0))
        for g in GLYPH[ch]:
            # 轉角磨圓
            q=np.array(g,float); L_=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]; u=np.linspace(0,L_[-1],90); q=np.c_[np.interp(u,L_,q[:,0]),np.interp(u,L_,q[:,1])]
            if ch!='0':
                for _ in range(26): q[1:-1]=.25*q[:-2]+.5*q[1:-1]+.25*q[2:]
            g=[tuple(v) for v in q]
            P=[o0+Vector(((x-.3)*s,.05*s*math.sin(y*3),(y-.5)*s)) for x,y in g]; tube('yr',P,.128*s,GOLD,14)
        lo=o0-Vector((0,0,.58*s)); tube('ys',[lo-Vector((-.03*s*math.sin(k*.7+i),0,.045*s*k)) for k in range(12)],.0055*s,CORD,2,False)
        G.append(par(set(bpy.data.objects)-b,'g%d'%i,o0))
    B=[g.location.copy() for g in G]
    for f in FR:
        a=2*math.pi*f/NF
        for i,g in enumerate(G): p=i*1.3; g.location=B[i]+Vector((.05*math.sin(a+p),0,.10*math.sin(a+p*1.4)+[.10,-.06,.05,-.09][i])); g.rotation_euler=(.10*math.sin(a+p),[-.08,.05,-.04,.09][i]+.05*math.sin(a+p+1),.30*math.sin(a+p*.8+.6)+.1)
        out('num/%03d.png'%f)
elif WHAT=='bal':
    for c in range(6):
        b=set(bpy.data.objects); balloon_(Vector((0,0,1.5)),1.35,LATEX[c],3.4,c*2.1); N_=set(bpy.data.objects)-b; out('bal%d.png'%c); [bpy.data.objects.remove(o) for o in N_]
elif WHAT=='flag':
    for f in FR:
        b=set(bpy.data.objects); a_=2*math.pi*f/NF
        w_=unit(7); 
        for (A_,B_,sag,n_,sd) in ((at(-.02,.10,7),at(.40,-.02,7),.040,13,0),(at(.36,-.02,7),at(.72,-.02,7),.034,12,2),(at(.68,-.02,7),at(1.03,.16,7),.040,13,1)):
            k=n_*6; P=[A_.lerp(B_,i/k)-UP*(sag*w_*(1-(2*i/k-1)**2)*(1+.05*math.sin(a_+sd))) for i in range(k+1)]; tube('fl',P,w_*.0006,CORD,3,False); h=.027
            for c in range(len(CLOTH)):
                vs,fs=[],[]
                for i in range(n_):
                    if (i+sd)%len(CLOTH)!=c: continue
                    p,q=P[i*6],P[i*6+5]; b0=len(vs); M_=8; ph=i*1.7+sd
                    for y in range(M_+1):
                        g_=y/M_
                        for x in range(M_+1): u=x/M_; e_=p.lerp(q,.5+(u-.5)*(1-g_*.97)); sw=.25+.45*math.sin(a_-i*.35+sd)+.18*math.sin(3*a_-i*.9); vs.append(tuple(e_-UP*(h*w_*g_)+BACK*(h*w_*g_*(.30*sw+.16*math.sin(ph+u*3.2+g_*3-3*a_)))+RIGHT*(h*w_*.20*g_*g_*math.sin(2*a_-i*.5+ph))))
                    fs+=[(b0+y*(M_+1)+x,b0+y*(M_+1)+x+1,b0+(y+1)*(M_+1)+x+1,b0+(y+1)*(M_+1)+x) for y in range(M_) for x in range(M_)]
                if vs: mesh('flag',vs,fs,CLOTH[c],True)
        out('flag/%03d.png'%f); [bpy.data.objects.remove(o) for o in set(bpy.data.objects)-b]
