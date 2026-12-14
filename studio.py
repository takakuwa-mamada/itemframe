import bpy as b,math
from math import sin,cos,pi
from mathutils import Vector
from pathlib import Path
C=b.context;S=C.scene
S.render.engine="CYCLES";S.cycles.samples=18;S.cycles.use_denoising=False;S.cycles.max_bounces=4
S.render.resolution_percentage=100;S.render.image_settings.file_format='JPEG';S.render.image_settings.quality=89
S.world.use_nodes=True
S.world.node_tree.nodes.get('Background').inputs[0].default_value=(.94,.97,1,1)
S.world.node_tree.nodes.get('Background').inputs[1].default_value=.65
S.view_settings.look='AgX - Medium High Contrast'
def mat(h,r=.38,m=0):
 a=b.data.materials.new(str(h));a.use_nodes=True;v=a.node_tree.nodes.get('Principled BSDF')
 v.inputs['Base Color'].default_value=tuple((int(h[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,)
 v.inputs['Metallic'].default_value=m;v.inputs['Roughness'].default_value=r;return a
def obj(m,bev=0):
 a=C.object;a.data.materials.append(m)
 if bev:
  t=a.modifiers.new('Round','BEVEL');t.width=bev;t.segments=5;a.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
 for p in a.data.polygons:p.use_smooth=True
 return a
def cyl(m,xyz,r,h,bev=.01,rot=(0,0,0)):
 b.ops.mesh.primitive_cylinder_add(vertices=96,radius=r,depth=h,location=xyz,rotation=rot);return obj(m,bev)
def box(m,xyz,dims,bev=.04,rot=(0,0,0)):
 b.ops.mesh.primitive_cube_add(size=1,location=xyz);a=C.object;a.dimensions=dims;b.ops.object.transform_apply(location=False,rotation=False,scale=True);a.rotation_euler=rot;return obj(m,bev)
def ring(m,xyz,r,w,rot=(0,0,0)):
 b.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=w,major_segments=96,minor_segments=20,location=xyz,rotation=rot);return obj(m)
def lathe(m,points,flute=0):
 n=192;verts=[];faces=[]
 for j,(r,z) in enumerate(points):
  for i in range(n):
   t=2*pi*i/n;R=r*(1+flute*sin(26*t));verts.append((R*cos(t),R*sin(t),z));k=n*j+i;u=n*j+(i+1)%n
   if j:faces.append((k-n,u-n,u,k))
 mesh=b.data.meshes.new("Turned");mesh.from_pydata(verts,[],faces)
 a=b.data.objects.new('Form',mesh);C.collection.objects.link(a);a.data.materials.append(m)
 for p in mesh.polygons:p.use_smooth=True
 sub=a.modifiers.new('Smooth','SUBSURF');sub.levels=1;sub.render_levels=1
def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def stage(ground,scale,z,angle=(4,-9,4),offset=0):
 b.ops.object.select_all(action='SELECT');b.ops.object.delete(use_global=False)
 b.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.002));obj(mat(ground,.77))
 for pos,power,size in [((-3.8,-4.5,6),430,3.8),((3,3.2,5.2),320,3.2),((4,-5,2),85,3)]:
  b.ops.object.light_add(type='AREA',location=pos);o=C.object;o.data.energy=power;o.data.shape='DISK';o.data.size=size;aim(o,(0,0,1))
 b.ops.object.camera_add(location=angle);S.camera=C.object;aim(S.camera,(offset,0,z));S.camera.data.type='ORTHO';S.camera.data.ortho_scale=scale
def save(i,w=960,h=960):
 S.render.resolution_x=w;S.render.resolution_y=h;S.render.filepath=str(Path.cwd()/'samples'/('ST-%03d.jpg'%i));b.ops.render.render(write_still=True)
front=(pi/2,0,0);ink=mat('1D2531');ivory=mat('FFF8E6');brass=mat('D79346',.26,.65)
stage('FAE4CC',4.4,1.12,(3,-10,3.9))
red=mat('F1490B',.24,.08)
lathe(red,[(0,0),(.68,0),(.72,.02),(.73,.06),(.71,.09),(.51,.16),(.25,.33),(.20,.6),(.2,1.42),(0,1.44)])
cyl(ink,(0,0,.012),.69,.024);cyl(brass,(0,0,1.1),.213,.08)
lathe(red,[(1.18,1.12),(1.205,1.12),(1.21,1.17),(1.19,1.46),(1.05,1.8),(.74,2.13),(.36,2.25),(0,2.28)])
cyl(ivory,(0,0,1.126),1.188,.02);cyl(brass,(.37,-.31,.221),.06,.105)
save(1,1200,900)
stage('D8E9E1',3.65,.85,(3,-9,4.7),.23)
mint=mat('45877C',.24);ring(mint,(.99,0,.89),.49,.136,front)
lathe(mint,[(0,0),(.67,0),(.77,.04),(.85,.18),(.9,1.48),(.9,1.59),(.87,1.61),(.81,1.61),(.795,1.58),(.79,1.42),(.76,.28),(.65,.17),(0,.17)])
save(2,1000,1000)
stage('D6E4F6',3.35,1.17,(4,-10,3.85))
blue=mat('254B9A',.28)
cyl(blue,(0,0,1.21),1.06,.54,.06,front);cyl(ivory,(0,-.275,1.21),.963,.035,.01,front);ring(blue,(0,-.28,1.21),.985,.053,front)
for j in range(12):
 a=j*pi/6;box(ink,(.82*sin(a),-.31,1.21+.82*cos(a)),(.05,.022,.17 if j%3==0 else .094),.009,(0,a,0))
for a,L,m,y in [(-1.04,.52,ink,-.331),(.92,.72,ink,-.358),(2.93,.74,red,-.38)]:
 box(m,((L-.11)*.5*sin(a),y,1.21+(L-.11)*.5*cos(a)),(.07 if m==ink else .026,.026,L+.11),.01,(0,a,0))
cyl(brass,(0,-.397,1.21),.069,.03,.01,front)
for d in (-1,1):cyl(blue,(d*.52,0,.17),.09,.39,.02,(0,-d*.35,0))
save(3,460,460)
stage('ECDBE6',4.35,1.22,(3,-9,3.45))
lathe(mat('8C5891'),[(0,.002),(.59,.002),(.67,.05),(.91,.42),(1,.8),(.89,1.19),(.70,1.5),(.46,1.75),(.38,2),(.46,2.41),(.45,2.44),(.38,2.44),(.35,2.39),(.26,1.8),(0,1.5)],.043)
save(4,900,1200)
stage('EEE1CD',3.8,1.13,(4,-9,5.3));wood=mat('BB7942',.45)
cyl(mat('D89F61',.38),(0,0,2),1.06,.25,.085)
for j in range(4):
 a=j*pi*.5;v=Vector((cos(a),sin(a),0));c=cyl(wood,(.84*v.x,.84*v.y,.975),.112,2,.03)
 c.rotation_euler=Vector((-.38*v.x,-.38*v.y,2)).to_track_quat('Z','Y').to_euler()
ring(wood,(0,0,.82),.865,.053)
save(5)
stage('F3E4C4',3.62,.92,(4,-11,4));yellow=mat('E9AF33')
box(yellow,(0,0,.87),(2.66,.86,1.64),.16)
for a in [-1,1]:cyl(ink,(a*.94,0,.071),.11,.142,.025)
for j in range(11):
 x=-1.05+j*.11;h=1.02-abs(5-j)**2*.012;box(ink,(x,-.431,.89),(.05,.036,h),.017)
for z,r in [(.57,.192),(1.21,.31)]:
 cyl(ink,(.687,-.465,z),r+.028,.08,.022,front);cyl(ivory,(.687,-.543,z),r,.155,.026,front);box(ink,(.687,-.624,z+r*.56),(.024,.012,r*.58),.006)
cyl(brass,(.58,0,1.75),.126,.15,.03);save(99)
stage('CFDFE1',3.95,1.39,(3,-10,4));steel=mat('3B606E',.27,.14)
lathe(steel,[(0,0),(.57,0),(.64,.02),(.65,.14),(.65,1.92),(.61,2.13),(.41,2.31),(.4,2.49),(0,2.5)])
cyl(ink,(0,0,2.52),.415,.12,.02);cyl(mat('CC956B'),(0,0,2.73),.442,.325,.025)
for z in [1.01,1.12,1.23]:ring(ivory,(0,0,z),.651,.012)
save(7,900,1100)
