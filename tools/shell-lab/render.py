"""Offscreen OpenGL renders of the exported geometry. No reference image is used."""
from inputs import OUT, np, Image
import moderngl as gl
import trimesh
from PIL import ImageDraw,ImageFont
import sys
ctx = gl.create_standalone_context()
ctx.enable(gl.DEPTH_TEST)
prog = ctx.program(vertex_shader="""#version 330
in vec3 pos,normal,color;
in vec2 tex;
uniform mat3 rot;
uniform vec2 scale;
out vec3 N,C;
out vec2 UV;
void main(){
 vec3 p=rot*pos;
 N=rot*normal; C=color; UV=tex;
 gl_Position=vec4(p.xy*scale,-0.48*p.z,1.);
}
""",fragment_shader="""#version 330
in vec3 N,C;
in vec2 UV;
uniform sampler2D albedo;
uniform int mode;
out vec4 frag;
void main(){
 vec3 n=normalize(N);
 vec3 light=normalize(vec3(-.5,.85,.55));
 float key=max(0.,dot(n,light));
 float rim=pow(max(0.,dot(n,normalize(vec3(.75,.4,-.42)))),2.);
 float shine=pow(max(0.,dot(n,normalize(light+vec3(0,0,1)))),36.);
 vec3 c=mode==1?texture(albedo,UV).rgb:C;
 vec3 sh=c*(.52+.51*key+.17*n.y)+.13*shine+.24*rim*vec3(.7,.85,1.);
 if(mode==1) sh=c*(.88+.37*key+.12*n.y)+.085*shine+.14*rim*vec3(.7,.85,1.);
 frag=vec4(sh,1.);
}
""")
def render(stem,angles,w,h,clay=False):
    scene=trimesh.load_scene(OUT/(stem+'.glb'),process=False)
    geom=scene.dump()
    center=scene.bounds.mean(axis=0)
    s=2./scene.extents[1]
    draws=[]
    for g in geom:
        pos=(g.vertices-center)*s
        col=np.full_like(pos,[.75,.715,.65])
        uv=np.zeros((len(pos),2))
        tex=None
        if not clay and g.visual.kind=='vertex': col=g.visual.vertex_colors[:,:3]/255.
        if not clay and g.visual.kind=='texture':
            mat=g.visual.material
            img=getattr(mat,'baseColorTexture',None)
            if img is None: img=getattr(mat,'image',None)
            if img is not None:
                uv=g.visual.uv
                tex=ctx.texture(img.size,3,img.convert('RGB').transpose(Image.Transpose.FLIP_TOP_BOTTOM).tobytes())
                tex.build_mipmaps()
        vbo=ctx.buffer(np.column_stack([pos,g.vertex_normals,col,uv]).astype('f4').tobytes())
        ibo=ctx.buffer(g.faces.astype('u4').tobytes())
        vao=ctx.vertex_array(prog,[(vbo,'3f 3f 3f 2f','pos','normal','color','tex')],ibo)
        draws.append((vao,tex,vbo,ibo))
    frames=[]
    fbo=ctx.simple_framebuffer((w*2,h*2),components=3)
    fbo.use()
    for angle in angles:
        a=np.radians(angle)
        c,d=np.cos(a),np.sin(a)
        prog['rot'].write(np.array([[c,0,-d],[0,1,0],[d,0,c]],dtype='f4').T.tobytes())
        prog['scale'].value=(.88*h/w,.88)
        fbo.clear(.079,.096,.115)
        for vao,tex,*_ in draws:
            prog['mode'].value=int(tex is not None)
            if tex:tex.use()
            vao.render()
        frames.append(Image.frombytes('RGB',fbo.size,fbo.read(components=3)).transpose(Image.Transpose.FLIP_TOP_BOTTOM).resize((w,h),Image.Resampling.LANCZOS))
    for draw in draws:
        for obj in draw:
            if obj is not None:obj.release()
    fbo.release()
    return frames

def sheet(name,rows,angles,w,h):
    im=Image.new('RGB',(len(angles)*w,len(rows)*(h+44)),(20,24,29))
    for j,(stem,label,clay) in enumerate(rows):
        y=j*(h+44)
        for i,frame in enumerate(render(stem,angles,w,h,clay)):
            im.paste(frame,(i*w,y+44))
            draw=ImageDraw.Draw(im)
            draw.rectangle((i*w,y,(i+1)*w-1,y+43),fill=(31,39,46))
            draw.text((i*w+18,y+10),label+'    /    '+str(angles[i])+'°',font=ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc',16),fill=(231,199,144))
    im.save(OUT/(name+'.png'))
if __name__=='__main__':
    sheet('check',[(x,x,False) for x in sys.argv[1:]],[0,90,180,-90],268,285)
