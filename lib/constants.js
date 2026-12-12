/* Lists and wording copied from the OreLink prototype. */
export const MINERALS=["Gold","Lithium","Chrome","Nickel","Copper","Coal","Tantalite","Diamonds","Other"];
export const DISTRICTS=["Kadoma","Kwekwe","Shurugwi","Mazowe","Bindura","Gwanda","Zvishavane","Mutare","Bikita","Other"];
export const CTRY=["Zimbabwe","South Africa","Zambia","Mozambique","Botswana","Malawi","Other"];
export const PROV=["Select"].concat(["Harare","Bulawayo","Manicaland","Mashonaland Central","Mashonaland East","Mashonaland West","Masvingo","Matabeleland North","Matabeleland South","Midlands"]);
export const IDT=["National Registration Card (National ID)","Driver\u2019s licence","Passport","Residence permit"];
export const RSN=[["sell","I want to sell minerals","miner","Seller"],["buy","I want to buy minerals","buyer","Buyer"],["equip","I want to buy or sell equipment","miner","Seller"],["svc","I offer mining services or supplies","miner","Service provider"],["look","I am just browsing the market","buyer","Buyer"]];
export const SVC=[{c:"Mining contractors",s:["Contract mining and earthworks","Drilling and blasting contractors","Haulage and logistics contractors","Maintenance and engineering contractors","Mine construction and infrastructure contractors"]},{c:"Mineral processors",s:["Custom milling and gold-processing centres","Mineral beneficiation and concentration plants","Assay laboratories and metallurgical testwork","Tailings reprocessing and recovery specialists"]},{c:"Equipment rental and sharing"},{c:"Spare parts and emergency equipment support"},{c:"Geologists, surveyors and exploration consultants"},{c:"Health, safety and environmental services"},{c:"Mine water and power solutions"},{c:"Procurement and tender matching"},{c:"Mineral transport, weighing and sampling"}];
export const SVI=["\u26cf\ufe0f","\u2699\ufe0f","\ud83d\ude9c","\ud83d\udd27","\ud83e\udded","\ud83e\uddba","\ud83d\udca7","\ud83d\udccb","\ud83d\ude9a"];
export const ECAT=["Drills","Pumps","Crushers and mills","Generators","Safety gear","Vehicles","Other"];
export const EA=[["Drills","⛏️","#2b3a2f"],["Pumps","💧","#17384a"],["Crushers and mills","⚙️","#3a3326"],["Generators","⚡","#3a2f17"]];
export const LICT=["Select","Registered mining claim","Special grant","Mining lease","Gold buyer or dealer licence","Export permit","Other","I do not have one yet"];
export const FUELT=["Diesel","Petrol","Paraffin","LPG","Solar equipment","Batteries"];
export const FUELIC=["Select","Fuel dealer licence","Fuel retail licence","Solar installer registration","Company registration","Other","I do not have one yet"];
export const NW_S=[["Mining sector attracts new investment","Sample text for the demo. News posted by the OreLink team will appear here."],["New lithium processing plans announced","Sample text for the demo. Admins can post real headlines, photos and videos."],["Safety training for small-scale miners","Sample text for the demo. Tap the arrows or swipe to see more."],["Licensed gold buyers expand their networks","Sample text for the demo. Real news replaces these sample cards."],["Chrome output and the Great Dyke","Sample text for the demo. Replace with news from your own sources."],["Demand grows for second-hand equipment","Sample text for the demo. News cards show a photo, headline and summary."],["Mining events and workshops this season","Sample text for the demo. Post events and notices from the admin page."]];
export const PR_S=[["Gold","USD / troy ounce",2395.8,1.24,29.3,"gold"],["Silver","USD / troy ounce",28.41,.62,.17,"silver"],["Platinum","USD / troy ounce",972.1,-.35,-3.4,"platinum"],["Copper","USD / tonne",9480,.8,75,"copper"],["Nickel","USD / tonne",16820,-.42,-71,"nickel"],["Lithium","USD / tonne",11250,.9,100,"lithium"],["Chrome ore","USD / tonne",285,.3,.85,"chrome"],["Coal","USD / tonne",112.5,-.8,-.9,"coal"],["Tantalite","USD / lb",76,.5,.38,"tantalite"],["Palladium","USD / troy ounce",1010.5,-.2,-2,"silver"]];
export const EV_S=[["Zimbabwe Mining Expo","Harare","Sample event. Real events posted by the OreLink team appear here."],["Small-scale Miners Workshop","Kadoma","Sample event. Admins can add events from the Events page."],["Mineral Processing Masterclass","Kwekwe","Sample event. Tap the arrows or swipe to see more."],["Mining Safety Day","Bindura","Sample event. Replace with your own events."],["Equipment Trade Fair","Bulawayo","Sample event. Each event has a date and a place."],["Gold Buyers Meetup","Mutare","Sample event. Real events replace these sample cards."],["Investors and Suppliers Networking","Gweru","Sample event. Past events drop off automatically."]];
export const DC={Kadoma:[-18.33,29.92],Kwekwe:[-18.93,29.81],Shurugwi:[-19.67,30.01],Mazowe:[-17.51,30.97],Bindura:[-17.3,31.33],Gwanda:[-20.94,29],Zvishavane:[-20.33,30.03],Mutare:[-18.97,32.67],Bikita:[-20.08,31.65],Other:[-17.83,31.05]};

// OreLink's WhatsApp channel, where all OreLink updates are posted
export const WA_CHANNEL = 'https://whatsapp.com/channel/0029VbE213hDTkK04XkmPI3G'

// Company and support details shown on Help, Terms, Privacy, About and the landing footer.
// Fill COMPANY.legal, COMPANY.reg and COMPANY.address once the company is registered.
export const COMPANY = { legal: '', reg: '', address: '', city: 'Zimbabwe' }
export const SUPPORT = { phone: '+263 77 812 4252', wa: 'https://wa.me/263778124252', email: 'orelinkzw@gmail.com', hours: 'Monday to Saturday, 06:00 to 18:00' }
// Fees. Keep in step with FEE_PERSON_USD / FEE_COMPANY_USD on the server.
export const FEES = { person: 50, company: 100 }
export const LEGAL_UPDATED = '2 December 2026'
// "OreLink, run by X (Private) Limited, company number Y" once registered; until then a plain line.
export function whoRuns() {
  if (!COMPANY.legal) return 'OreLink is a Zimbabwean business. Company registration is in progress.'
  return 'OreLink is run by ' + COMPANY.legal + ', registered in Zimbabwe' + (COMPANY.reg ? ', company number ' + COMPANY.reg : '') + (COMPANY.address ? ', ' + COMPANY.address : '') + '.'
}
