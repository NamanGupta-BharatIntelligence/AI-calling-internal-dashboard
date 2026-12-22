const dictionary: Record<string,string> = {
  true:"हाँ",false:"नहीं",yes:"हाँ",no:"नहीं",anytime:"कभी भी",permanent:"स्थायी",temporary:"अस्थायी",
  plaster:"प्लास्टर", plastering:"प्लास्टर", masonry:"ठोकाई / चिनाई", waterproofing:"वॉटरप्रूफ़िंग", "leakage repair":"लीकेज रिपेयर", "old delhi":"पुरानी दिल्ली", "construction labour":"निर्माण मज़दूर", construction:"निर्माण कार्य", labour:"मज़दूर", mason:"राजमिस्त्री", carpenter:"बढ़ई",
  electrician:"इलेक्ट्रीशियन", plumber:"प्लंबर", driver:"ड्राइवर", delivery:"डिलीवरी", cook:"रसोइया", chef:"शेफ",
  "chinese cook":"चाइनीज़ रसोइया", "house help":"घरेलू काम", cleaning:"सफ़ाई", housekeeping:"हाउसकीपिंग",
  security:"सुरक्षा",tailor:"दर्ज़ी",welder:"वेल्डर",painter:"पेंटर",helper:"हेल्पर",packing:"पैकिंग",
  waiter:"वेटर",gardener:"माली",mechanic:"मकैनिक",operator:"ऑपरेटर",tiles:"टाइल्स",sales:"बिक्री",loader:"लोडिंग",
  warehouse:"गोदाम",factory:"फ़ैक्ट्री",farming:"खेती", "anywhere in india":"भारत में कहीं भी",
  mumbai:"मुंबई", bombay:"मुंबई", pune:"पुणे", nashik:"नाशिक", delhi:"दिल्ली", thane:"ठाणे", patna:"पटना",
  "navi mumbai":"नवी मुंबई", jaipur:"जयपुर", "nashik road":"नाशिक रोड", day:"दिन",month:"महीना",hour:"घंटा",
  week:"हफ़्ता",year:"साल",job:"काम","square foot":"वर्ग फुट",person:"व्यक्ति", kilogram:"किलो",

  "delivery boy":"डिलीवरी का काम","delivery rider":"डिलीवरी का काम","factory work":"फ़ैक्ट्री का काम",
  "delivery partner":"डिलीवरी का काम","delivery executive":"डिलीवरी का काम","security guard":"सुरक्षा गार्ड",
  order:"ऑर्डर",orders:"ऑर्डर",piece:"पीस",shift:"शिफ़्ट",daily:"रोज़",monthly:"महीना",
  today:"आज",tomorrow:"कल",immediately:"तुरंत",immediate:"तुरंत",urgent:"जल्दी",asap:"जल्द से जल्द",
  morning:"सुबह",evening:"शाम",night:"रात",provided:"मिलेगा",available:"उपलब्ध", "not provided":"नहीं मिलेगा",
  "full time":"पूरा समय","part time":"पार्ट टाइम", "day shift":"दिन की शिफ़्ट","night shift":"रात की शिफ़्ट",
  days:"दिन",weeks:"हफ़्ते",months:"महीने",years:"साल",hours:"घंटे",yrs:"साल",hrs:"घंटे",experience:"अनुभव",
  "any work":"कोई भी काम",work:"काम",workers:"कामगार",to:"से",and:"और",or:"या",from:"से",per:"प्रति",
  panvel:"पनवेल",taloja:"तलोजा",dombivli:"डोंबिवली",dombivali:"डोंबिवली",vashi:"वाशी",chembur:"चेंबूर",
  kalyan:"कल्याण",andheri:"अंधेरी",bandra:"बांद्रा",kurla:"कुर्ला",powai:"पवई",noida:"नोएडा",
  bengaluru:"बेंगलुरु",bangalore:"बेंगलुरु",hyderabad:"हैदराबाद",gurgaon:"गुड़गाँव",india:"भारत",
  fresher:"नया",freshers:"नए कामगार",experienced:"अनुभवी",team:"टीम",negotiable:"बात करके तय होगा",
};

// Approximate unfamiliar Roman spellings locally, without sending profile text to a service.
const sounds: Record<string,string> = {
  kh:"ख",gh:"घ",ch:"च",jh:"झ",th:"थ",dh:"ध",ph:"फ",bh:"भ",sh:"श",
  b:"ब",c:"क",d:"ड",f:"फ़",g:"ग",h:"ह",j:"ज",k:"क",l:"ल",m:"म",n:"न",p:"प",q:"क",
  r:"र",s:"स",t:"ट",v:"व",w:"व",x:"क्स",y:"य",z:"ज़",
};
const vowels: Record<string,[string,string]> = {
  a:["अ",""],aa:["आ","ा"],i:["इ","ि"],ee:["ई","ी"],u:["उ","ु"],oo:["ऊ","ू"],
  e:["ए","े"],o:["ओ","ो"],ai:["ऐ","ै"],au:["औ","ौ"],
};
function spell(word:string) {
  let result="", consonant=false;
  for(let i=0;i<word.length;i++){
    const pair=word.slice(i,i+2);
    const key=sounds[pair]||vowels[pair] ? pair : word[i];
    i+=key.length-1;
    if(vowels[key]){
      result+=vowels[key][consonant?1:0];
      consonant=false;
    } else {
      result+=(consonant?"्":"")+sounds[key];
      consonant=true;
    }
  }
  return result;
}
const phrases=Object.keys(dictionary).filter(k=>k.includes(" ")).sort((a,b)=>b.length-a.length);
const words=new RegExp("\\b(?:"+phrases.join("|")+")\\b|[a-z]+","gi");
export function hindi(value:string) {
  return value.trim().replace(words, token=>{
    const key=token.toLowerCase();
    return Object.hasOwn(dictionary,key) ? dictionary[key] : spell(key);
  });
}
