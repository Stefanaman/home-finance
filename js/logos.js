// Supplier logos. In order: a picture uploaded for the bill, the supplier's website typed on the bill,
// or a match in the general lists below of UK suppliers and councils. Otherwise the app shows initials.
// These lists are generic on purpose: this repository is public, so they must never be trimmed to the household's own suppliers.

const SUPPLIERS = `
octopus energy|octopus=octopus.energy; british gas=britishgas.co.uk; edf energy|edf=edfenergy.com; e.on next|eon next|e.on|eon=eonnext.com
ovo energy|ovo=ovoenergy.com; scottish power|scottishpower=scottishpower.co.uk; utilita=utilita.co.uk; utility warehouse=uw.co.uk
so energy=so.energy; good energy=goodenergy.co.uk; ecotricity=ecotricity.co.uk; outfox the market|outfox energy=outfoxthemarket.co.uk; sse=sse.com
thames water|^thames=thameswater.co.uk; affinity water|^affinity=affinitywater.co.uk; south east water=southeastwater.co.uk; southern water|^southern=southernwater.co.uk
severn trent=stwater.co.uk; anglian water|^anglian=anglianwater.co.uk; united utilities=unitedutilities.com; yorkshire water|^yorkshire=yorkshirewater.com
wessex water|^wessex=wessexwater.co.uk; south west water=southwestwater.co.uk; northumbrian water|^northumbrian=nwl.co.uk; welsh water|dwr cymru=dwrcymru.com
scottish water=scottishwater.co.uk; ses water=seswater.co.uk; portsmouth water=portsmouthwater.co.uk
bt broadband|bt=bt.com; sky broadband|sky tv|sky=sky.com; virgin media=virginmedia.com; talktalk|talk talk=talktalk.co.uk; plusnet=plus.net
vodafone=vodafone.co.uk; ee=ee.co.uk; o2=o2.co.uk; three=three.co.uk; giffgaff=giffgaff.com; tesco mobile=tescomobile.com; voxi=voxi.co.uk
smarty=smarty.co.uk; lebara=lebara.co.uk; id mobile=idmobile.co.uk; hyperoptic=hyperoptic.com; community fibre=communityfibre.co.uk
zen internet|zen=zen.co.uk; toob=toob.co.uk; gigaclear=gigaclear.com; now broadband|now tv|nowtv=nowtv.com
tv licensing|tv licence=tvlicensing.co.uk; netflix=netflix.com; disney+|disney plus|disney=disneyplus.com; amazon prime|prime video|amazon=amazon.co.uk
spotify=spotify.com; apple=apple.com; youtube=youtube.com; google=google.com; microsoft=microsoft.com; audible=audible.co.uk
playstation=playstation.com; nintendo=nintendo.com; xbox=xbox.com
aviva=aviva.com; admiral=admiral.com; direct line=directline.com; churchill=churchill.com; axa=axa.co.uk; lv insurance|lv=lv.com; more than=morethan.com
hastings direct|hastings=hastingsdirect.com; legal & general|legal and general=legalandgeneral.com; homeprotect=homeprotect.co.uk; hiscox=hiscox.co.uk
saga=saga.co.uk; petplan=petplan.co.uk; many pets|manypets|bought by many=manypets.com; vitality=vitality.co.uk; bupa=bupa.com; rac=rac.co.uk
the aa|aa=theaa.com; green flag=greenflag.com; homeserve=homeserve.co.uk; nfu mutual=nfumutual.co.uk; royal london=royallondon.com; zurich=zurich.co.uk
nationwide=nationwide.co.uk; natwest=natwest.com; barclays|barclaycard=barclays.co.uk; hsbc=hsbc.co.uk; lloyds=lloydsbank.com; halifax=halifax.co.uk
santander=santander.co.uk; starling=starlingbank.com; monzo=monzo.com; first direct=firstdirect.com; tsb=tsb.co.uk; american express|amex=americanexpress.com
pure gym|puregym=puregym.com; the gym group|the gym=thegymgroup.com; david lloyd=davidlloyd.co.uk; nuffield health=nuffieldhealth.com
national trust=nationaltrust.org.uk; english heritage=english-heritage.org.uk; rspb=rspb.org.uk; hello fresh|hellofresh=hellofresh.co.uk; gousto=gousto.co.uk
tesco=tesco.com; sainsbury's|sainsburys=about.sainsburys.co.uk; ocado=ocado.com; waitrose=waitrose.com; dvla=gov.uk; hmrc=gov.uk
honda=honda.co.uk; toyota=toyota.co.uk; vauxhall=vauxhall.co.uk; volkswagen financial|vwfs=vwfs.co.uk; volkswagen|vw=volkswagen.co.uk; bmw=bmw.co.uk
audi=audi.co.uk; mercedes|mercedes benz=mercedes-benz.co.uk; nissan=nissan.co.uk; kia=kia.com; hyundai=hyundai.com; skoda=skoda.co.uk; volvo=volvocars.com
tesla=tesla.com; ^mini=mini.co.uk; peugeot=peugeot.co.uk; renault=renault.co.uk; citroen=citroen.co.uk; fiat=fiat.co.uk; mazda=mazda.co.uk; suzuki=suzuki.co.uk
land rover=landrover.com; jaguar=jaguar.co.uk; lexus=lexus.co.uk; ^mg|mg motor=mg.co.uk; dacia=dacia.co.uk; motonovo=motonovofinance.com; close brothers=closebrothers.com
`;

// UK councils whose website has a usable icon. The address is the name without spaces plus .gov.uk, unless one is given.
// Matched on the whole name, with or without words such as "Borough Council".
const COUNCILS = `
adur=adur-worthing; ashford; babergh; barking and dagenham=lbbd; barnet; barnsley; bassetlaw; bedford; birmingham; blaby; blackpool; bolton
boston; bournemouth christchurch and poole=bcpcouncil; bracknell forest=bracknell-forest; braintree; breckland; brent; brentwood
brighton and hove=brighton-hove; bristol; broadland=southnorfolkandbroadland; bromley; broxbourne; buckinghamshire; burnley; calderdale
cambridge; camden; cannock chase=cannockchasedc; canterbury; central bedfordshire; charnwood; chelmsford; cheltenham; cheshire east
cheshire west and chester; chorley; colchester; cotswold; coventry; cumberland; dacorum; darlington; dartford; derby; derbyshire dales
doncaster; dudley; durham; east devon; east hampshire=easthants; east hertfordshire=eastherts; east lindsey=e-lindsey; east suffolk
eastbourne=lewes-eastbourne; eastleigh; enfield; epping forest=eppingforestdc; epsom and ewell=epsom-ewell; erewash; exeter; fareham; fenland
folkestone and hythe=folkestone-hythe; fylde; gateshead; gedling; gloucester; great yarmouth=great-yarmouth; greenwich=royalgreenwich
guildford; hackney; hammersmith and fulham=lbhf; harborough; haringey; harlow; hart; hartlepool; hastings; havering; hertsmere; high peak
hillingdon; hinckley and bosworth=hinckley-bosworth; horsham; hounslow; huntingdonshire; hyndburn=hyndburnbc; ipswich; isle of wight=iow
islington; kingston upon hull=hull; kingston upon thames=kingston; knowsley; lambeth; lancaster; leeds; leicester; lewes=lewes-eastbourne
lewisham; lichfield=lichfielddc; lincoln; liverpool; maidstone; maldon; malvern hills; manchester; mansfield; medway; melton; merton
mid devon; mid suffolk; mid sussex; milton keynes=milton-keynes; new forest; newark and sherwood=newark-sherwooddc
newcastle upon tyne=newcastle; newham; north devon; north east derbyshire=ne-derbyshire; north hertfordshire=north-herts
north lincolnshire=northlincs; north norfolk=north-norfolk; north northamptonshire=northnorthants; north warwickshire=northwarks
north west leicestershire=nwleics; north yorkshire=northyorks; northumberland; nuneaton and bedworth; oadby and wigston=oadby-wigston; oldham
oxford; pendle; peterborough; plymouth; portsmouth; preston; redbridge; redcar and cleveland=redcar-cleveland
reigate and banstead=reigate-banstead; ribble valley; richmond upon thames=richmond; rochdale; rochford; rossendale; rother; rugby; runnymede
rushmoor; rutland; salford; sandwell; sevenoaks; sheffield; shropshire; slough; solihull; somerset; south cambridgeshire=scambs
south derbyshire; south holland=sholland; south kesteven; south norfolk=southnorfolkandbroadland; south oxfordshire=southoxon; south ribble
south staffordshire=sstaffs; south tyneside; southampton; southend on sea=southend; southwark; spelthorne; st albans; st helens
stafford=staffordbc; staffordshire moorlands=staffsmoorlands; stevenage; stockport; stockton on tees=stockton; stoke on trent=stoke
stratford on avon=stratford; sunderland; surrey heath; sutton; swale; swindon; tameside; teignbridge; telford and wrekin=telford
tendring=tendringdc; test valley; tewkesbury; thanet; three rivers; thurrock; torbay; torridge; trafford; uttlesford
vale of white horse=whitehorsedc; walsall; waltham forest; wandsworth; warwick=warwickdc; watford; waverley; welwyn hatfield=welhat
west berkshire=westberks; west lindsey=west-lindsey; west northamptonshire=westnorthants; west oxfordshire=westoxon; west suffolk
westmorland and furness; wiltshire; winchester; windsor and maidenhead=rbwm; wirral; woking; wokingham; wolverhampton; worcester
worthing=adur-worthing; wychavon; wyre; wyre forest=wyreforestdc; york; aberdeen=aberdeencity; aberdeenshire; angus
argyll and bute=argyll-bute; east ayrshire=east-ayrshire; east dunbartonshire=eastdunbarton; east lothian; east renfrewshire; edinburgh
falkirk; fife; glasgow; highland; inverclyde; midlothian; moray; north ayrshire=north-ayrshire; north lanarkshire; orkney islands=orkney
renfrewshire; scottish borders=scotborders; shetland islands=shetland; stirling; west dunbartonshire=west-dunbarton; west lothian
blaenau gwent=blaenau-gwent; bridgend; caerphilly; cardiff; carmarthenshire; ceredigion; denbighshire; flintshire; gwynedd=gwynedd.llyw.cymru
isle of anglesey=anglesey; merthyr tydfil=merthyr; monmouthshire; neath port talbot=npt; newport; pembrokeshire; powys; swansea; torfaen
`;

const norm = (v) => ' ' + String(v ?? '').toLowerCase().replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9+]+/g, ' ').trim() + ' ';

// An alias starting with ^ must be the whole name, for short names that are also everyday words.
const LIST = SUPPLIERS.split(/[;\n]/).map((x) => x.trim()).filter(Boolean).flatMap((entry) => {
  const cut = entry.lastIndexOf('=');
  return entry.slice(0, cut).split('|').map((alias) => [norm(alias), entry.slice(cut + 1), alias.startsWith('^')]);
}).filter(([alias]) => alias.trim()).sort((a, b) => b[0].length - a[0].length); // longest first, so "tesco mobile" beats "tesco"

const COUNCIL_WORDS = /\b(council tax|council|borough|district|city|county|metropolitan|london|royal|unitary|authority|of(?= *$)|^ *the)\b/g;
const councilName = (v) => norm(norm(v).replace(COUNCIL_WORDS, ' ').replace(/^ *of /, ' '));
const COUNCIL = new Map(COUNCILS.split(/[;\n]/).map((x) => x.trim()).filter(Boolean).map((entry) => {
  const [name, site = name.replace(/ /g, '')] = entry.split('=');
  return [norm(name), site.includes('.') ? site : site + '.gov.uk'];
}));

// Turns "https://www.example.co.uk/login" or "example.co.uk" into "example.co.uk"; anything else gives ''.
export function domainOf(text) {
  const m = /^(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?:[/:?#].*)?$/i.exec(String(text ?? '').trim());
  return m ? m[1].toLowerCase() : '';
}

export function knownDomain(...names) {
  for (const n of names) {
    const hay = norm(n);
    const hit = LIST.find(([alias, , whole]) => (whole ? hay === alias : hay.includes(alias)));
    if (hit) return hit[1];
    const council = COUNCIL.get(councilName(n));
    if (council) return council;
  }
  return '';
}

export const isPicture = (v) => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(v ?? ''));

// Only the website address goes to Google's icon service: no names, amounts or dates.
export function logoUrl(bill) {
  if (isPicture(bill.logo)) return bill.logo;
  const domain = domainOf(bill.website) || knownDomain(bill.supplier, bill.name);
  return domain ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128` : '';
}

export function initials(bill) {
  const words = String(bill.supplier || bill.name || '?').trim().split(/\s+/);
  return (words[0][0] + (words[1] ? words[1][0] : '')).toUpperCase();
}

// Shrinks an uploaded picture so it fits in one Google Sheets cell (50,000 characters at most).
export async function shrinkPicture(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const size of [128, 96, 64]) {
      const w = img.naturalWidth || size, h = img.naturalHeight || size;
      const k = Math.min(1, size / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL('image/png');
      if (out.length < 45000) return out;
    }
  } finally { URL.revokeObjectURL(url); }
  throw new Error('That picture is too large. Try a simpler one.');
}
