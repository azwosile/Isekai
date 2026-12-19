from PIL import Image
from pathlib import Path
src=Image.open('public/assets/world2d/stone.webp').convert('RGBA')
box=(0,0,1536,185)
im=src.crop(box)
p=im.load()
for y in range(im.height):
  for x in range(im.width):
    r,g,b,a=p[x,y]
    if g>130 and g>r*1.2 and g>b*1.15:
      p[x,y]=(r,g,b,0)
    elif g>118 and g>r*1.1 and g>b*1.07:
      p[x,y]=(r,g,b,max(0,min(255,int((g-r)*3))))
im.save('public/assets/world2d/white-tide-platform.png')

def transform(src_path, out_path, sx, sy, angle):
    im=Image.open(src_path).convert('RGBA')
    im=im.resize((round(im.width*sx), round(im.height*sy)), Image.Resampling.LANCZOS)
    im=im.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)
    canvas=Image.new('RGBA',(420,460),(0,0,0,0))
    canvas.alpha_composite(im,((canvas.width-im.width)//2,(canvas.height-im.height)//2))
    canvas.save(out_path)
transform('public/assets/enemies/prism-petal-spirit-idle.png','public/assets/enemies/prism-petal-spirit-charge-clean.png',.88,1.10,-1.8)
transform('public/assets/enemies/prism-petal-spirit-idle.png','public/assets/enemies/prism-petal-spirit-hit-clean.png',1.14,.82,5.0)
print('wrote platform and clean action frames')
