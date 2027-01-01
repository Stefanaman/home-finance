// Supplier logos. In order: a picture uploaded for the bill, the supplier's website typed on the bill,
// or a match in this general list of well-known UK suppliers. Otherwise the app shows initials.
// This list is generic on purpose: this repository is public, so it must never be trimmed to the household's own suppliers.

const SUPPLIERS = `
octopus energy|octopus=octopus.energy; british gas=britishgas.co.uk; edf energy|edf=edfenergy.com; e.on next|eon next|e.on|eon=eonnext.com
ovo energy|ovo=ovoenergy.com; scottish power|scottishpower=scottishpower.co.uk; utilita=utilita.co.uk; utility warehouse=uw.co.uk
so energy=so.energy; good energy=goodenergy.co.uk; ecotricity=ecotricity.co.uk; outfox the market|outfox energy=outfoxthemarket.co.uk; sse=sse.com
thames water=thameswater.co.uk; affinity water=affinitywater.co.uk; south east water=southeastwater.co.uk; southern water=southernwater.co.uk
severn trent=stwater.co.uk; anglian water=anglianwater.co.uk; united utilities=unitedutilities.com; yorkshire water=yorkshirewater.com
wessex water=wessexwater.co.uk; south west water=southwestwater.co.uk; northumbrian water=nwl.co.uk; welsh water|dwr cymru=dwrcymru.com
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
`;

const norm = (v) => ' ' + String(v ?? '').toLowerCase().replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9+]+/g, ' ').trim() + ' ';

const LIST = SUPPLIERS.split(/[;\n]/).map((x) => x.trim()).filter(Boolean).flatMap((entry) => {
  const cut = entry.lastIndexOf('=');
  return entry.slice(0, cut).split('|').map((alias) => [norm(alias), entry.slice(cut + 1)]);
}).filter(([alias]) => alias.trim()).sort((a, b) => b[0].length - a[0].length); // longest first, so "tesco mobile" beats "tesco"

// Turns "https://www.example.co.uk/login" or "example.co.uk" into "example.co.uk"; anything else gives ''.
export function domainOf(text) {
  const m = /^(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?:[/:?#].*)?$/i.exec(String(text ?? '').trim());
  return m ? m[1].toLowerCase() : '';
}

export function knownDomain(...names) {
  for (const n of names) {
    const hay = norm(n);
    const hit = LIST.find(([alias]) => hay.includes(alias));
    if (hit) return hit[1];
  }
  return '';
}

export const isPicture = (v) => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(v ?? ''));

// Only the website address goes to Google's icon service: no names, amounts or dates.
export function logoUrl(bill) {
  if (isPicture(bill.logo)) return bill.logo;
  const domain = domainOf(bill.website) || knownDomain(bill.supplier, bill.supplier ? '' : bill.name);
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
