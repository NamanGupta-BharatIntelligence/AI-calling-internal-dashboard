import { hindi } from "./workHindi";
import { publicRole } from "./publicRole";

export type CardFacts = {
  start?: string; duration?: string; shift?: string; food?: string; stay?: string;
  role: "employee" | "employer"; name: string; skills: string[]; locations: string[];
  minimum: number | null; maximum: number | null; wage: number | null; period: string;
  updated?: string; current?: string; home?: string; any_work?: boolean; team: boolean; area: string; experience: string; workers: string;
};
function wageAmount(f: CardFacts) {
  const money = (n:number) => n.toLocaleString("en-IN");
  const range = f.minimum && f.maximum && f.minimum !== f.maximum ? money(f.minimum)+"–"+money(f.maximum) : money(f.wage ?? 0);
  return "₹"+range;
}
export async function renderWorkCard(f: CardFacts) {
  await document.fonts.ready;
  const c=document.createElement("canvas");
  c.width=1080; c.height=1350;
  const g=c.getContext("2d");
  if(!g) throw new Error("Card preview unavailable");
  const ink="#272568", gold="#f5a916", dark="#1c1b35", pale="#f3f4f9";
  const ctx=g;
  function box(x:number,y:number,w:number,h:number,bg:string,r=26) {
    ctx.fillStyle=bg; ctx.beginPath(); ctx.roundRect(x,y,w,h,r); ctx.fill();
  }
  function font(size:number,weight:number) {
    ctx.font=weight+" "+size+'px "Noto Sans Devanagari","Nirmala UI","Kohinoor Devanagari",Mangal,Arial,sans-serif';
  }
  function text(s:string,x:number,y:number,w:number,size:number,color:string,weight=700,align:CanvasTextAlign="left") {
    s=s.trim()||"—";
    font(size,weight);
    while(ctx.measureText(s).width>w && size>22){size--;font(size,weight);}
    if(ctx.measureText(s).width>w){
      let clipped="";
      for(const {segment} of new Intl.Segmenter("hi").segment(s)){
        if(ctx.measureText(clipped+segment+"…").width>w) break;
        clipped+=segment;
      }
      s=clipped+"…";
    }
    ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(s,x,y);
  }
  const hiring=f.role==="employer";
  const missingWork="काम की जानकारी के लिए बात करें";
  const missingPlace=hiring?"जगह अभी तय नहीं है":"जगह की जानकारी नहीं है";
  const skills=f.skills.map(hindi);
  const city=[f.area,...f.locations].filter(Boolean).map(hindi).join(", ") || missingPlace;
  const current=hiring?city:f.current?"अभी "+hindi(f.current)+" में":missingPlace;
  const summary=skills.slice(0,3).map(s=>s.split(" / ")[0]);
  const last=summary.pop();
  const headline=summary.length?summary.join(", ")+" और "+last:last||missingWork;
  box(0,0,1080,1350,"#fff",0);box(0,0,1080,391,ink,0);
  box(64,50,48,48,gold,11);
  text("फ",88,83,38,30,ink,700,"center");text("फला",125,85,160,34,"white");
  box(730,42,286,64,gold,32);
  ctx.strokeStyle=ink;ctx.lineWidth=4;ctx.lineCap="round";ctx.lineJoin="round";
  ctx.beginPath();ctx.moveTo(767,75);ctx.lineTo(775,83);ctx.lineTo(791,66);ctx.stroke();
  text(hiring?"काम उपलब्ध":"कामगार उपलब्ध",810,83,185,30,ink);
  const name=publicRole[f.role];
  const initial=Array.from(new Intl.Segmenter("hi").segment(name))[0]?.segment || "—";
  box(66,164,172,172,gold,86);box(72,170,160,160,"#443fa4",80);
  text(initial,152,268,136,58,"white",700,"center");
  text(name,274,201,742,70,"white");
  text(headline,276,261,740,28,"#c9c9e3",500);
  ctx.fillStyle=gold;
  ctx.fill(new Path2D("M290 323 C283 315 278 309 278 303 A12 12 0 1 1 302 303 Q302 310 290 323 M290 298 a5 5 0 1 0 .1 0 M290 301 a2 2 0 1 0 .1 0"),"evenodd");
  text(current,318,317,698,27,"#c9c9e3",500);
  text(hiring?"किस काम की ज़रूरत है":"क्या काम आता है",64,449,952,23,"#646478",500);
  const tags=skills.length?skills.slice(0,4):[missingWork];
  if(skills.length>4)tags[3]="+"+(skills.length-3);
  let size=29;
  const widths=()=>{font(size,700);return tags.map(t=>Math.ceil(ctx.measureText(t).width)+54);};
  const room=952-17*(tags.length-1);
  while(size>24 && widths().reduce((a,b)=>a+b,0)>room)size--;
  const sizes=widths();
  let left=64;
  tags.forEach((tag,i)=>{
    const width=Math.min(sizes[i],1016-left-(tags.length-i-1)*135);
    box(left,478,width,80,"#e9e8f8",21);text(tag,left+width/2,529,width-32,size,ink,700,"center");
    left+=width+17;
  });
  box(64,584,468,186,"#fff6e5");box(548,584,468,186,pale);
  text(hiring?"वेतन":"वेतन की उम्मीद",96,635,403,23,"#855800",500);
  text(f.wage && f.period ? wageAmount(f) : "बात करके तय होगा",96,696,403,42,dark);
  if(f.wage && f.period) text("प्रति "+hindi(f.period)+(f.team?" (टीम)":""),96,750,403,23,"#626175",500);
  text(hiring?"काम की जगह":"कहाँ काम करेंगे",580,635,404,23,"#626175",500);
  text(city,580,688,404,30,dark);
  box(64,786,952,280,pale);
  const notes=hiring?[f.workers?"कामगारों की संख्या: "+hindi(f.workers):"",hindi(f.experience || "")]:
    [f.home?"घर: "+hindi(f.home):"",f.any_work?"कोई भी काम करने को तैयार":f.experience?"अनुभव: "+hindi(f.experience):""];
  const details = [["शुरुआत",f.start],["अवधि",f.duration],["शिफ़्ट",f.shift],
    ["खाना",f.food],["रहना",f.stay]] as const;
  const summaryNote=notes.filter(Boolean).join(", ");
  const fields=details.flatMap(([label,value])=>value ? [[label,hindi(value)]] : []);
  if(summaryNote) fields.unshift(["ध्यान दें",summaryNote]);
  fields.forEach(([label,value],i)=>{
    const x=96+(i%2)*460, y=822+Math.floor(i/2)*86;
    text(label,x,y,424,21,"#626175",500);
    text(value,x,y+36,424,27,dark);
  });
  if(!fields.length) text("बाकी जानकारी फ़ोन पर लें",96,932,884,26,"#626175",500);
  const updated=f.updated?new Intl.DateTimeFormat("hi-IN",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(f.updated)):"—";
  text("* जानकारी "+(hiring?"नियोक्ता":"कामगार")+" ने फ़ोन पर बताई है · अपडेट: "+updated,64,1112,952,18,"#717184",400);
  box(64,1148,952,158,ink,32);
  const lead="इंटरव्यू तय करने के लिए ";
  text(lead.trim(),100,1216,530,31,"white");
  const x=100+ctx.measureText(lead).width;
  text("1",x,1216,32,31,gold);text("भेजें",x+29,1216,130,31,"white");
  text("संपर्क: फला",978,1204,340,19,"#dad9ef",400,"right");
  text("+91 79654 82235",978,1262,350,29,"white",700,"right");
  return new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error("Unable to render card")),"image/jpeg",0.95));
}
