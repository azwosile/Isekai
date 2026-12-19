from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path
src=Image.open('public/assets/enemies/prism-petal-spirit-sheet-v3.png').convert('RGBA')
outdir=Path('public/assets/enemies'); outdir.mkdir(parents=True,exist_ok=True)

def cut(name, box, polys, size=(420,460)):
    crop=src.crop(box)
    mask=Image.new('L', crop.size, 0)
    d=ImageDraw.Draw(mask)
    for poly in polys: d.polygon([(x-box[0],y-box[1]) for x,y in poly], fill=255)
    # soften only the hand-traced boundary by one pixel
    mask=mask.filter(ImageFilter.GaussianBlur(0.55))
    crop.putalpha(mask)
    # trim to a stable canvas, keeping visual scale consistent
    canvas=Image.new('RGBA', size, (0,0,0,0))
    scale=min((size[0]-24)/crop.width,(size[1]-24)/crop.height)
    crop=crop.resize((round(crop.width*scale),round(crop.height*scale)),Image.Resampling.LANCZOS)
    canvas.alpha_composite(crop,((size[0]-crop.width)//2,(size[1]-crop.height)//2))
    canvas.save(outdir/name)

# Front idle pose. The mask is hand-traced around each visible paper part.
cut('prism-petal-spirit-idle.png',(35,35,385,475),[
[(154,118),(161,61),(205,38),(253,63),(270,128),(212,158)],
[(43,151),(101,119),(164,143),(151,224),(76,243)],
[(244,142),(315,116),(376,153),(335,226),(260,222)],
[(54,263),(94,216),(165,244),(149,303),(67,318)],
[(254,243),(323,214),(378,259),(347,318),(273,300)],
[(170,146),(211,130),(273,201),(264,324),(210,376),(150,326),(141,205)],
[(150,311),(132,353),(91,380),(44,425),(72,452),(119,422),(151,374),(173,337)],
[(270,316),(300,350),(326,388),(364,425),(332,452),(293,421),(270,376),(250,338)]
])
# Charging pose from the bottom-center frame.
cut('prism-petal-spirit-charge.png',(500,520,930,950),[
[(658,617),(700,555),(759,592),(805,653),(752,683)],
[(523,630),(604,591),(675,628),(651,714),(554,714)],
[(765,622),(847,585),(906,644),(860,730),(780,712)],
[(573,731),(626,695),(694,727),(673,781),(588,789)],
[(744,730),(808,689),(868,741),(835,792),(755,781)],
[(654,643),(720,600),(790,676),(781,805),(716,858),(650,802),(618,701)],
[(654,795),(620,831),(576,859),(535,907),(576,928),(625,898),(673,849),(694,815)],
[(779,801),(819,834),(845,875),(892,918),(861,941),(820,909),(786,867),(760,824)]
])
# Stagger pose from the bottom-left frame.
cut('prism-petal-spirit-stagger.png',(70,510,430,930),[
[(222,625),(238,548),(290,526),(335,570),(344,649),(283,676)],
[(95,641),(165,597),(237,631),(219,721),(127,728)],
[(307,633),(383,598),(426,646),(391,729),(315,720)],
[(137,748),(190,710),(256,740),(231,793),(154,803)],
[(273,746),(342,711),(393,757),(362,806),(288,795)],
[(221,665),(284,620),(351,698),(338,809),(282,862),(204,812),(181,718)],
[(202,799),(176,840),(131,870),(89,908),(114,927),(162,899),(204,853),(229,821)],
[(337,803),(365,840),(389,878),(426,909),(397,929),(361,900),(331,863),(311,823)]
])
print('wrote enemy transparent sprites')
