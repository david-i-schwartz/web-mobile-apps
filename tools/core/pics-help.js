/* ---------- pics-help: pictures for the core's own ? help boxes (core 1.9; core/pics.js lays them out) ---------- */
HOOK.start.push(()=>{
  const P=PICS,one=APP.unit.one,many=APP.unit.many,has=id=>document.querySelector(id),R='#D7262E',Y='#F6CF2A',B='#2457B8',W='#FFFFFF';
  const pic=()=>P.cells([B,B,Y],[B,R,Y],[R,R,R]),small=(...r)=>P.cells(...r);
  const add=(id,list)=>P.help(id,list.filter(Boolean));
  add('t-tap',[
    {cap:'See one '+one,alt:'With Inspect on, tap a '+one+' to see its colour and place.',show:[P.btn('Inspect'),P.tap(P.color(R)),P.text('Red, row 3')]},
    has('[data-v="mark"]')&&{cap:'Mark it placed',alt:'With Mark placed on, tap a '+one+' to tick it off as you build. Tap it again to untick it.',show:[P.btn('Mark placed'),P.tap(P.color(R)),P.icon('check',26)]},
    has('[data-v="edit"]')&&{cap:'Paint your own',alt:'With Edit on, drag across '+many+' to paint them.',show:[P.btn('Edit'),small([W,W,W],[W,W,W]),small([R,R,R],[W,W,W])]},
    {cap:'Zoom in and out',alt:'Plus zooms in, minus zooms out, and Fit shows the whole grid again.',show:[[P.soft(P.icon('plus',18)),P.soft(P.icon('minus',18))],P.icon('search',28),P.soft('Fit')]},
    {cap:'Move around',alt:'Zoomed in, drag inside the grid to move around.',show:[P.icon('finger',28),P.icon('move',28)]},
    has('#cmp')&&{cap:'Compare',alt:'The Compare slider under the grid slides your picture over the '+many+'.',show:[P.slide(50),P.icon('photo',28),pic()]}]);
  add('t-pic',[{cap:'Picture to '+many,alt:'Choose a picture and it turns into '+many+'. It never leaves this browser.',show:[P.icon('photo',34),pic()]}]);
  add('t-crop',[
    {cap:'Move or resize it',alt:'Drag the box to move it. Drag its corners to resize it.',show:[P.icon('finger',28),P.icon('crop',30)]},
    {cap:'Cut plain edges',alt:'Auto-trim cuts away flat borders.',show:[P.soft('Auto-trim'),P.icon('photo',30)]}]);
  add('t-size',[has('[data-step="size.across"]')
    ?{cap:'Whole boards',alt:'Choose a board, then how many go across and down.',show:[[P.soft(P.icon('minus',18)),P.text('2'),P.soft(P.icon('plus',18))],[P.icon('grid',28),P.icon('grid',28)]]}
    :{cap:'Slide for size',alt:'The Width slider sets how many '+many+' go across.',show:[P.slide(20),small([R,Y],[Y,R]),P.slide(80),small([R,Y,R,Y],[Y,R,Y,R],[R,Y,R,Y])]}]);
  add('t-bg',[
    {cap:'Clear the background',alt:'Leave background empty clears the colour round the edges of the picture, so those '+many+' stay empty.',show:[small([B,B,B],[B,R,B],[B,B,B]),[P.icon('check',22)],small(['','',''],['',R,''],['','',''])]},
    {cap:'Clear more',alt:'Raise the tolerance to clear more.',show:[P.slide(25),P.slide(75)]},
    {cap:'Pick the colour',alt:'If the background is not at the edges, tap Pick background colour, then tap that colour in the crop picture.',show:[P.soft('Pick'),P.tap(P.color(B))]}]);
  add('t-col',[
    {cap:'Leave a colour out',alt:'Tap a colour to leave it out. Tap it again to put it back.',show:[[P.color(R,Y),P.tap(P.color(B))],P.color(R,Y)]},
    {cap:'Use fewer colours',alt:'The Max colours slider keeps only the most useful colours.',show:[P.slide(25),P.color(R,B)]}]);
  add('t-dith',[
    {cap:'Closest colour',alt:'Match by sets how the closest colour is measured. RGB is quick, and the others follow how eyes see colour.',show:[P.color('#E2553D'),P.color(R)]},
    {cap:'One colour each',alt:'Sample by sets how each '+one+' takes its colour from the part of the picture under it.',show:[P.icon('photo',28),P.color(R)]},
    {cap:'Mix two colours',alt:'Dithering mixes colours in a pattern to suggest a shade the palette lacks.',show:[P.color('#E9812C'),small([R,Y,R,Y],[Y,R,Y,R])]},
    {cap:'Drop rare ones',alt:'Merge rare gives colours that are hardly used to their nearest neighbour.',show:[small([R,R,R],[R,'#E9812C',R]),small([R,R,R],[R,R,R])]}]);
  add('t-prog',[
    {cap:'Tick as you build',alt:'Choose Mark placed above the grid, then tap '+many+' as you place them.',show:[P.btn('Mark placed'),P.tap(P.color(R)),P.icon('check',26)]},
    {cap:'One colour only',alt:'Tap a colour in the list to show only that colour.',show:[P.tap(P.color(R)),small(['','',''],['',R,''],[R,R,R])]}]);
  add('t-proj',[
    {cap:'Save your work',alt:'Save project file keeps all your work in a file on your device. Nothing is uploaded.',show:[P.btn('Save'),P.icon('page',30),P.icon('phone',30)]},
    {cap:'Open it later',alt:'Open project file brings your work back just as it was.',show:[P.soft('Open'),P.icon('page',30),pic()]}]);
});
