// What the names in a question mean, written down before the code that reads them. Each line is a
// question and its reading:
//
//   kind/id        a record or a place that is named
//   kind/id|id     a name that several records have: nothing is chosen for the visitor
//   -kind/id       a reading that would be wrong
//   (none)         no record with a proper name and no place
//
// Map records, blocks, bodies, tables and places have proper names, so those are complete: one that
// is found and not listed is a mistake. Layers, routes, terms, guide sections and events have names
// made of ordinary words. Those listed must be found, and others may be found as well.
//
// A glossary term inside a subject that the site does not cover is not listed: "what does AGO cost"
// asks for a price, and not what AGO is.
//
// The real content in data/ is meant. A record that is renamed there changes its line here.

export const plainNames = `
# Map records by their name
Where is the Dangote refinery? -> asset/dangote
Is the Port Harcourt refinery working? -> asset/port-harcourt
Who runs Kaduna refinery? -> asset/kaduna-refinery
Where is the Waltersmith refinery? -> asset/waltersmith-refinery
Tell me about Azikel refinery -> asset/azikel-refinery
When did the Duport modular refinery start? -> asset/duport-refinery
Where is the AIPCC Koko refinery? -> asset/aipcc-koko-refinery
Is the Edo refinery open? -> asset/edo-refinery
Who operates the Agbami field? -> asset/agbami
Where is Bonga field? -> asset/bonga
Tell me about the Ubeta field -> asset/ubeta
Where is the Stubb Creek field? -> asset/stubb-creek
Who operates Umusadege field? -> asset/umusadege
Where is the Forcados Oil Terminal? -> asset/forcados-oil-terminal
Who owns Qua Iboe Terminal? -> asset/qua-iboe-terminal
Where is Brass River Oil Terminal? -> asset/brass-river-oil-terminal
Show me the Egina FPSO -> asset/egina-fpso
Is the Cawthorne FSO in use? -> asset/cawthorne-fso
What is the status of the Escravos gas plant? -> asset/escravos-gas-plant
Where is the Soku gas plant? -> asset/soku-gas-plant
Where is Obite gas plant? -> asset/obite-gas-plant
Who runs the Oben gas plant? -> asset/oben-gas-plant
When will NLNG Train 7 be ready? -> asset/nlng-train-7
Where is the Greenville LNG plant? -> asset/greenville-lng-rumuji
Is Olokola LNG built? -> asset/olokola-lng
Which states does the Escravos-Lagos Pipeline System cross? -> asset/escravos-lagos-pipeline-system
Who owns the West African Gas Pipeline? -> asset/west-african-gas-pipeline
Is the Ajaokuta-Kaduna-Kano pipeline finished? -> asset/akk
What is the status of the Obiafu-Obrikom-Oben pipeline? -> asset/ob3
Where is Egbin Power Station? -> asset/egbin-power-station
Who owns the Azura-Edo Power Station? -> asset/azura-edo-power-station
Where is the Okpai Power Station? -> asset/okpai-power-station
Where is the Alaoji power plant? -> asset/alaoji-power-station-nipp
Is Ihovbor power plant working? -> asset/ihovbor-power-station-nipp
Where is Suleja depot? -> asset/suleja-products-depot
Where is the Rainoil Calabar depot? -> asset/rainoil-calabar-depot
Who runs the Conoil Apapa depot? -> asset/conoil-apapa-depot
Where is the NIPCO Apapa LPG terminal? -> asset/nipco-apapa-lpg-terminal
Who owns the Matrix Warri terminal? -> asset/matrix-warri-terminal
Where is the Ilasamaja CNG station? -> asset/nnpc-cng-ilasamaja

# Map records by a short form or another name
What is AKK? -> asset/akk
Is OB3 finished? -> asset/ob3
Who runs ELPS? -> asset/escravos-lagos-pipeline-system
WAGP owner -> asset/west-african-gas-pipeline
Who owns NLNG? -> asset/nigeria-lng
Where is EGTL? -> asset/escravos-gas-to-liquids-plant
QIT terminal location -> asset/qua-iboe-terminal
Is PHRC working? -> asset/port-harcourt
Who runs WRPC? -> asset/warri-refinery
Where is KRPC? -> asset/kaduna-refinery
Is MEPP running? -> asset/maiduguri-emergency-power-plant
Where is Sea Eagle? -> asset/sea-eagle-fpso-ea
Who owns Tamara Tokoni? -> asset/tamara-tokoni-oyo
Tell me about Transafam -> asset/afam-power-station-i-to-v
Where is Afam VI? -> asset/afam-vi-power-station
Where is the Bayelsa IPP? -> asset/yenagoa-independent-power-plant
Who runs Aba power plant? -> asset/aba-integrated-power-project
Where is Bonny terminal? -> asset/bonny-oil-terminal
Is Lekki refinery the biggest? -> asset/dangote
Where is the Honeywell depot? -> asset/hogl-honeywell-depot

# States
Which depots are in Delta State? -> state/delta layer/depot
What is in Rivers State? -> state/rivers
Is there a refinery in Edo? -> state/edo layer/refinery
Are there pipelines in Ogun? -> state/ogun layer/pipeline
What infrastructure is in Borno? -> state/borno
Terminals in Akwa Ibom -> state/akwa-ibom layer/terminal
What is on the map in Cross River? -> state/cross-river
Show refineries in Kaduna State -> state/kaduna layer/refinery
Which gas plants are in Imo? -> state/imo layer/processing
Is there oil in Kogi? -> state/kogi
What do you have for Bayelsa? -> state/bayelsa
Petrol stations in Kano -> state/kano route/filling-station
Is there a depot in Katsina? -> state/katsina layer/depot
Does Abia have an oil field? -> state/abia
Anything in Abuja? -> state/fct
What is in the FCT? -> state/fct
Assets in the Federal Capital Territory -> state/fct
Is there a CNG station in Ekiti? -> state/ekiti layer/cng
Oil in Anambra -> state/anambra
What is there in Niger State? -> state/niger

# Zones, regions and other countries
Which states are in the South-South? -> zone/south-south
Depots in the north east -> zone/north-east layer/depot
Is there a refinery in the south west? -> zone/south-west layer/refinery
What is in the North Central zone? -> zone/north-central
Power plants in the south-east -> zone/south-east layer/power
What infrastructure is in the Niger Delta? -> region/niger-delta
Compare Nigeria with Angola -> country/angola
Does Ghana buy gas from Nigeria? -> country/ghana
How much oil does Libya produce? -> country/libya
Crude production in Saudi Arabia -> country/saudi-arabia
How much gas does the US produce? -> country/united-states
Petrol price in South Africa -> country/south-africa
Is Nigeria ahead of Algeria? -> country/algeria
Exports to the United Kingdom -> country/united-kingdom
Refineries in Equatorial Guinea -> country/equatorial-guinea layer/refinery

# Regulators, agencies and companies
Who is NUPRC? -> body/nuprc
How do I contact NMDPRA? -> body/nmdpra
Who is the upstream regulator? -> body/nuprc
Which fees does NMDPRA charge? -> body/nmdpra
Is NNPC owned by the government? -> body/nnpc
What does NCDMB want from contractors? -> body/ncdmb
Figures from the Central Bank of Nigeria -> body/cbn
Do you use NBS data? -> body/nbs
Does NOSDRA publish spills? -> body/nosdra
Who leads the Ministry of Petroleum Resources? -> body/mpr
Do you use World Bank data? -> body/world-bank
Which sources come from NEITI? -> body/neiti
Who owns Seplat Energy? -> body/seplat
Is Savannah Energy listed? -> body/savannah
Who owns Oando PLC? -> body/oando
Do you quote Wood Mackenzie? -> body/wood-mackenzie
Do I need the Corporate Affairs Commission? -> body/cac
Is TotalEnergies in Nigeria? -> body/totalenergies
Who runs the Presidential CNG Initiative? -> body/pi-cng
What does the Federal Road Safety Corps check? -> body/frsc

# Blocks of the licensing round
Tell me about PPL 2A139 -> block/ppl-2a139
Where is PPL 3012? -> block/ppl-3012
Is PPL 303-DO deep offshore? -> block/ppl-303-do
What is the signature bonus for PPL 2A127? -> block/ppl-2a127
PPL 3023 terrain -> block/ppl-3023

# Business routes
How do I start LPG distribution? -> route/lpg-distribution
How do I open a filling station? -> route/filling-station
What does a petrol station cost? -> route/filling-station
How do I start petroleum product haulage? -> route/petroleum-haulage
What do I need for an LPG refilling plant? -> route/lpg-refilling-plant
How do I start a cooking gas business? -> route/lpg-distribution
How do I open an engine oil shop? -> route/lubricants-distribution
Can I start a calibration company? -> route/inspection-and-calibration
What does a CNG conversion centre need? -> route/cng-refuelling
How do I set up an oil service company? -> route/upstream-service-company

# Terms, guide sections and events
What is an OML? -> term/oil-mining-lease
What does API gravity mean? -> term/api-gravity
Define condensate -> term/condensate
What is a mother station? -> term/mother-station
Meaning of bridging -> term/bridging
What is a marginal field? -> term/marginal-field
Explain gas flaring -> term/gas-flaring
What does PSC stand for? -> term/production-sharing-contract
What is a signature bonus? -> term/signature-bonus
What is DPR? -> term/dpr
How to cite this site -> guide/about-citing
What does the Act say on marginal fields? -> guide/pia-marginal-fields
Host community money: the 3% contribution and what damage costs -> guide/pia-host-community-money
What is an OGISP? -> term/service-permit
What is an MDOGISP? -> term/midstream-downstream-service-permit
When is the monthly royalty return due? -> event/monthly-royalty-return
When is the annual royalty return due? -> event/annual-royalty-return
When are the monthly flare and vent logs due? -> event/monthly-flare-logs
When is the estimated tax return for petroleum operations due? -> event/estimated-tax-return
`;

export const hardNames = `
# One name for several records: say so, and choose none
Omotosho power plant -> asset/omotosho-i-power-station|omotosho-ii-power-station-nipp
Where is Geregu power station? -> asset/geregu-i-power-station|geregu-ii-power-station-nipp
Is the Olorunsogo power plant running? -> asset/olorunsogo-i-power-station|olorunsogo-ii-power-station-nipp
Omoku power plant, where e dey? -> asset/omoku-ii-power-station-nipp|omoku-power-station
What is the capacity of Sapele power station? -> asset/sapele-ogorode-power-station-nipp|sapele-power-station-steam
Afam power station -> asset/afam-power-station-i-to-v|afam-vi-power-station
Where is the Afam power plant? -> asset/afam-power-station-i-to-v|afam-vi-power-station
Who owns the Rainoil depot? -> asset/rainoil-calabar-depot|rainoil-ijegun-depot|rainoil-oghara-depot
Rainoil depots -> asset/rainoil-calabar-depot|rainoil-ijegun-depot|rainoil-oghara-depot
Is the Pinnacle depot open? -> asset/pinnacle-lekki-terminal|pinnacle-warri-terminal-and-jetty
Warri depot -> asset/matrix-warri-terminal|pinnacle-warri-terminal-and-jetty
Who runs the Butane Energy LPG plant? -> asset/butane-energy-lpg-plant-bauchi|butane-energy-lpg-plant-kaduna|butane-energy-lpg-plant-katsina
Is the Eleme refinery open? -> asset/african-refinery-port-harcourt|port-harcourt
Warri and Kaduna refineries -> asset/warri-refinery asset/kaduna-refinery
Are the Port Harcourt, Warri and Kaduna refineries open? -> asset/port-harcourt asset/warri-refinery asset/kaduna-refinery
Edo refineries -> state/edo layer/refinery
Edo and Delta refineries -> state/edo state/delta layer/refinery
Escravos pipeline -> asset/amukpe-escravos-crude-pipeline|escravos-lagos-pipeline-system|escravos-odidi-pipeline

# A further word that settles it. It is a part of the name then
geregu 1 power station status -> asset/geregu-i-power-station
olorunsogo 2 capacity in megawatts -> asset/olorunsogo-ii-power-station-nipp
Omotosho NIPP -> asset/omotosho-ii-power-station-nipp
Sapele 2 power plant -> asset/sapele-ogorode-power-station-nipp
Afam 6 power plant -> asset/afam-vi-power-station
abeg where rainoil depot dey for Oghara -> asset/rainoil-oghara-depot
Where is the Rainoil depot in Oghara? -> asset/rainoil-oghara-depot
Is the Pinnacle depot in Lekki open? -> asset/pinnacle-lekki-terminal
NNPC depot in Suleja -> asset/suleja-products-depot
Mobil depot in Apapa -> asset/11-plc-apapa-terminal town/apapa
Where is the Butane Energy plant in Bauchi? -> asset/butane-energy-lpg-plant-bauchi

# The words of a name in another order, or with others between them
refinery Kaduna -> asset/kaduna-refinery
Is the refinery at Port Harcourt working? -> layer/refinery town/port-harcourt
depot Warri Matrix -> asset/matrix-warri-terminal
Terminal Forcados status -> asset/forcados-oil-terminal
Is the pipeline from Ajaokuta to Kano finished? -> asset/akk
The Escravos to Lagos pipeline -> asset/escravos-lagos-pipeline-system
Is the pipeline from Escravos to Odidi in use? -> asset/escravos-odidi-pipeline
Ajaokuta Kaduna Kano gas pipeline -> asset/akk
Lagos Escravos pipeline -> asset/escravos-lagos-pipeline-system
OB/OB gas plant -> asset/ob-ob-gas-plant
Is the Chevron Escravos crude terminal in Delta? -> asset/escravos-terminal state/delta
Bonny crude terminal -> asset/bonny-oil-terminal

# A name inside a longer name
Port Harcourt -> town/port-harcourt
What is in Port Harcourt? -> town/port-harcourt
Port Harcourt refinery -> asset/port-harcourt
African Refinery Port Harcourt status -> asset/african-refinery-port-harcourt
Akpo West -> asset/akpo-west
Is Akpo producing? -> asset/akpo
Is the Akpo FPSO in Akpo field? -> asset/akpo-fpso asset/akpo
Bonga South West -> asset/bonga-south-west-aparo
Is Bonga South West part of Bonga? -> asset/bonga-south-west-aparo asset/bonga
Where is Bonny River Terminal? -> asset/bonny
Is Bonny LNG next to Bonny terminal? -> asset/nigeria-lng asset/bonny-oil-terminal
What is the API gravity of Bonny Light? -> term/bonny-light
Is Bonny Light sweet crude? -> term/bonny-light term/sweet-crude
What is light sweet crude? -> term/sweet-crude
Southfield Utorogu gas plant -> asset/southfield-utorogu-gas-plant
Is Utorogu gas plant near the Utorogu CNG station? -> asset/utorogu-gas-plant asset/starzs-gas-cng-utorogu
NIPCO LPG terminal and NIPCO depot -> asset/nipco-apapa-lpg-terminal asset/nipco-apapa-terminal
Trans-Amadi power station -> asset/trans-amadi-power-station
Azura Edo -> asset/azura-edo-power-station
Accugas pipeline -> asset/accugas-pipeline-network
Accugas plant -> asset/uquo-gas-plant
ANOH to OB3 pipeline -> asset/anoh-ob3-spur-line
Is ANOH connected to OB3? -> asset/anoh asset/ob3
Greenville and Ajaokuta LNG -> asset/greenville-lng-rumuji asset/ajaokuta-small-lng
West African Gas Pipeline Company -> body/wapco
Niger Delta Power Holding Company -> body/ndphc
Niger Delta Petroleum Resources refinery -> asset/aradel-refinery
Seplat Oben -> asset/oben-gas-plant
NNPC Enugu depot -> asset/enugu-products-depot
Dangote Petroleum Refinery -> asset/dangote
Geregu Generation Company -> asset/geregu-ii-power-station-nipp
Nigerian Content Development Fund -> term/nigerian-content-development-fund
Extractive Industries Transparency Initiative -> body/eiti
Nigeria Extractive Industries Transparency Initiative -> body/neiti
Host community development trust -> term/host-community-development-trust
Petroleum prospecting licence -> term/petroleum-prospecting-licence
Crude oil theft -> term/crude-theft
Strategic reserve of petrol -> term/strategic-stock -term/reserves

# A state inside a record, and a record with the name of a state
Who operates the Oyo field? -> asset/oyo-field
Is there an oil field in Oyo State? -> state/oyo
Where is the Oyo FPSO? -> asset/tamara-tokoni-oyo
Oyo -> state/oyo
Is the Oyo field in Oyo State? -> asset/oyo-field state/oyo
Edo refinery or a refinery in Lagos? -> asset/edo-refinery state/lagos layer/refinery
Kaduna LPG plant -> asset/butane-energy-lpg-plant-kaduna
Enugu depot -> asset/enugu-products-depot
Is there a depot in Enugu? -> state/enugu layer/depot
Is there a pipeline to Kaduna? -> state/kaduna layer/pipeline
Delta power station -> asset/ughelli-delta-power-station
Which gas power plants are in Delta? -> state/delta layer/power
Delta refineries -> state/delta layer/refinery
Akwa Ibom power plant -> state/akwa-ibom layer/power
Ibom power plant -> asset/ibom-power-station
Lagos depots -> state/lagos layer/depot
Lagos pipeline -> state/lagos layer/pipeline
Kano refinery -> state/kano layer/refinery
Cross River power plants -> state/cross-river layer/power
Rainoil Lagos depot -> asset/rainoil-ijegun-depot
Ondo depot -> state/ondo layer/depot

# "Rivers", "Delta", "Plateau", "Niger" and "Imo" as names and as words
What do you have on Rivers? -> state/rivers
Rivers -> state/rivers
refineries in rivers -> state/rivers layer/refinery
Which rivers does the AKK pipeline cross? -> asset/akk
Do oil spills pollute rivers? -> (none)
Do spills reach rivers and creeks? -> (none)
Oil flows into rivers in Bayelsa -> state/bayelsa
What is on the map for River State? -> state/rivers
Is Cross Rivers State on the map? -> state/cross-river
Has the river been cleaned? -> (none)
Delta -> state/delta
oil in delta -> state/delta
What is the delta between June and July? -> (none)
What is the delta in crude output? -> (none)
Show the delta for gas since May -> (none)
Spills in the delta -> region/niger-delta
What is mapped in the Delta region? -> region/niger-delta
Is Delta part of the Niger Delta? -> state/delta region/niger-delta
Wetin dey for Delta State for this your map? -> state/delta
Has oil production reached a plateau? -> (none)
What is the plateau rate of an oil field? -> (none)
Is there gas in Plateau? -> state/plateau
Plateau State -> state/plateau
Is there a depot in Niger? -> state/niger layer/depot
Does Nigeria export petrol to Niger? -> country/niger-republic
Do Niger, Chad and Cameroon buy fuel here? -> country/niger-republic country/chad country/cameroon
Is there a refinery in the Niger Republic? -> country/niger-republic layer/refinery
Republic of Niger -> country/niger-republic
Does the pipeline cross the River Niger? -> layer/pipeline
Show Trans Niger Pipeline on the map -> layer/pipeline
Is the bridge over the Niger closed to tankers? -> (none)
Is Niger in the Niger Delta? -> state/niger region/niger-delta
Gas plants in imo -> state/imo layer/processing
Do tankers follow IMO rules? -> (none)
IMO 2020 sulphur limit -> term/sulphur-in-fuel
Imo and Abia -> state/imo state/abia

# Other countries and places that look like them
Does WAGP deliver to Benin, Togo and Ghana? -> asset/west-african-gas-pipeline country/benin-republic country/togo country/ghana
Is there a depot in Benin City? -> town/benin-city layer/depot
Petrol station in Benin -> town/benin-city route/filling-station
Gas exports to Benin Republic -> country/benin-republic
Benin NIPP -> asset/ihovbor-power-station-nipp
Is there oil in the Chad Basin? -> (none)
Drilling near Lake Chad -> (none)
Piracy in the Gulf of Guinea -> (none)
North Sea oil price -> (none)
Do you have North Sea Transition Authority data? -> body/nsta
Tell us about Bonga -> asset/bonga
give us the refineries -> layer/refinery
Angolan crude output -> country/angola
Is Nigerian output above Libyan output? -> country/libya
Is petrol cheaper than in Ghanaian stations? -> country/ghana
American rig count -> country/united-states term/active-rig
How does the UK regulate flaring? -> country/united-kingdom
Does the EU buy Nigerian LNG? -> country/europe
Compare us with Norway -> country/norway
West Africa -> country/africa

# Parts of the country in other words
Which refineries are in northern Nigeria? -> region/north layer/refinery
Depots in the north -> region/north layer/depot
Does the south have more depots than the north? -> region/south region/north layer/depot
What is in the southern states? -> region/south
southeastern Nigeria -> zone/south-east
Pipelines in the southwest -> zone/south-west layer/pipeline
Is there oil in the northeast of Nigeria? -> zone/north-east
South south states -> zone/south-south
Is it north of Lagos? -> state/lagos
Fields south of Port Harcourt -> town/port-harcourt

# Towns
refinery in Lekki -> town/lekki layer/refinery
Which refinery is in Eleme? -> town/eleme layer/refinery
gas plant around Kwale -> town/kwale layer/processing
Is there a depot in Apapa? -> town/apapa layer/depot
What is in Warri? -> town/warri
Is there a gas plant at Sapele? -> town/sapele layer/processing
Filling station in Ikeja -> town/ikeja route/filling-station
Filling station in Ibadan -> town/ibadan route/filling-station
How do I sell cooking gas in Aba? -> town/aba
What is on Bonny Island? -> town/bonny
Is there a power plant in Ughelli? -> town/ughelli layer/power
What is there in Yenagoa, Bayelsa? -> town/yenagoa state/bayelsa
Is there a depot in Maiduguri? -> town/maiduguri layer/depot
Is there a terminal in Brass? -> town/brass layer/terminal
Are brass valves allowed on a gas cylinder? -> (none)

# Not on the map, though a part of the name is
Is Bovas Ibafon depot open today? -> town/ibafon layer/depot
Where is the Kainji dam power station? -> (none)
Is Brass LNG going ahead? -> town/brass
Nembe Creek Trunk Line -> (none)
Where is the Mosimi depot? -> layer/depot
Is the BUA refinery ready? -> layer/refinery
Where is Zuma refinery? -> layer/refinery
Is the Lokoja refinery real? -> town/lokoja layer/refinery
OML 18 -> term/oil-mining-lease
Who owns OPL 245? -> (none)
PPL 261 -> term/petroleum-prospecting-licence

# People, companies and ordinary words with the name of a record
My name is Okoro -> (none)
Chief Okoro owns a filling station -> route/filling-station
Mr Madu wants to open a petrol station -> route/filling-station
Is Okoro producing? -> asset/okoro
Is the Madu field producing? -> asset/anyala-madu
Does the Dangote cement plant use gas? -> (none)
Is Dangote sugar refinery on the map? -> -layer/refinery
Aliko Dangote -> (none)
Is Dangote selling petrol? -> asset/dangote
How do I train 7 workers? -> (none)
Is train 7 finished? -> asset/nlng-train-7
My son wants to open a filling station -> route/filling-station
Do I need a SON certificate for lubricants? -> body/son
son certification for engine oil -> body/son
Is Shell still in Nigeria? -> body/shell
How thick is the shell of a storage tank? -> (none)
Mrs Ade sells diesel -> term/diesel
MRS depot -> asset/mrs-apapa-terminal
Is Matrix a marketer? -> body/matrix
Show the risk matrix for a depot -> layer/depot
What is the pinnacle of oil output? -> (none)
Does Renaissance run Bonny terminal? -> body/renaissance asset/bonny-oil-terminal
What is the MPR rate of the CBN? -> body/cbn
Is the MPR the ministry? -> body/mpr
What is on the football field? -> -layer/field
The bus terminal in Lagos -> state/lagos -layer/terminal
A POS terminal for my filling station -> route/filling-station -layer/terminal
Solar power plants in Kano -> state/kano -layer/power
Hydro power station in Niger State -> state/niger -layer/power
What is in the sales pipeline? -> -layer/pipeline
Water pipeline in Lagos -> state/lagos -layer/pipeline
Nigeria's foreign reserves -> -term/reserves
Is a forest reserve open to drilling? -> -term/reserves
I need this for my assignment -> -term/assignment-of-interest
What was the output two months ago? -> -term/diesel
three years ago -> -term/diesel
What does AGO cost? -> (none)
how much is ago today -> (none)
My mom sells kerosene -> term/kerosene -term/month-on-month
What is mom growth? -> term/month-on-month
Palm oil business -> -route/lubricants-distribution
Who is the operator of this website? -> -term/operator

# Misspelt names
Is the Dangote refinary open? -> asset/dangote
dangotee refinery -> asset/dangote
Port Harcout refinery -> asset/port-harcourt
portharcourt refinery -> asset/port-harcourt
port-harcourt refineries -> asset/port-harcourt
PH refinery -> asset/port-harcourt
depot in PH -> town/port-harcourt layer/depot
warri refinry -> asset/warri-refinery
Bonga feild -> asset/bonga
escravos lagos pipline -> asset/escravos-lagos-pipeline-system
forcadoes terminal -> asset/forcados-oil-terminal
qua ibo terminal -> asset/qua-iboe-terminal
egbin power staion -> asset/egbin-power-station
olorunshogo 1 -> asset/olorunsogo-i-power-station
waltersmit refinery -> asset/waltersmith-refinery
azikiel refinery -> asset/azikel-refinery
rain oil calabar depot -> asset/rainoil-calabar-depot
OB 3 pipeline -> asset/ob3
OB-3 -> asset/ob3
A.K.K. pipeline -> asset/akk
NLNG train seven -> asset/nlng-train-7
Train VII of NLNG -> asset/nlng-train-7 asset/nigeria-lng
Geregu one power plant -> asset/geregu-i-power-station
depots in akwaibom -> state/akwa-ibom layer/depot
Akwa-Ibom -> state/akwa-ibom
What is in Bayesla? -> state/bayelsa
nassarawa state -> state/nasarawa
zamfra -> state/zamfara
Anambara state -> state/anambra
crossriver -> state/cross-river
What does NUPCR do? -> body/nuprc
nmdrpa licence -> body/nmdpra
NNPCL figures -> body/nnpc
total energies -> body/totalenergies
Sepplat Energy -> body/seplat
What is flairing? -> term/gas-flaring

# Bodies in the words people use
Who is the downstream regulator? -> body/nmdpra
the petroleum minister -> body/mpr
Do I register with CAC? -> body/cac
Is my company registered at the corporate affairs commission -> body/cac
bureau of statistics figures -> body/nbs
data protection commission -> body/ndpc
Must I register with NDPC? -> body/ndpc
standards organisation -> body/son
Does NERC license power plants? -> body/nerc layer/power
electricity regulatory commission -> body/nerc
Is JODI data the same as NUPRC data? -> body/jodi body/nuprc
Seplat gas plants -> asset/east-area-project|oben-gas-plant|oso-gas-plant|sapele-gas-plant
NNPC refineries -> body/nnpc layer/refinery
Is Oando the owner of Okpai IPP? -> body/oando asset/okpai-power-station
Do I pay tax to FIRS? -> body/nrs
Who pays the FRSC fee? -> body/frsc
What does VON say? -> body/von
CBN and NBS -> body/cbn body/nbs
Does USGS estimate reserves? -> body/usgs term/reserves

# Blocks in the words people use
block 2A139 -> block/ppl-2a139
2a139 -> block/ppl-2a139
PPL2A139 -> block/ppl-2a139
ppl 303 do -> block/ppl-303-do
PPL 303 -> block/ppl-303-do
Is block 3012 in shallow water? -> block/ppl-3012
Is block 3012 the same as PPL 3018? -> block/ppl-3012 block/ppl-3018
We need 3012 litres -> (none)

# Routes, guide sections and events in the words people use
How do I sell cooking gas? -> route/lpg-distribution
I want to sell gas for cooking -> route/lpg-distribution
Can I open a gas shop? -> route/lpg-distribution
How do I become a petroleum marketer? -> route/filling-station
I want to buy a fuel tanker for business -> route/petroleum-haulage
Can I convert cars to CNG? -> route/cng-refuelling
Requirements for a CNG refueling station -> route/cng-refuelling
Which deposit does the gas logistics route need? -> route/gas-logistics-software
Does gas software cost less to start than a filling station? -> route/gas-logistics-software route/filling-station
Who licenses LPG retail? -> route/lpg-distribution
Can I use someone else's pipeline? -> guide/pia-third-party-access
Is there third party access to depots? -> guide/pia-third-party-access layer/depot
Does Nigeria keep an emergency fuel reserve? -> guide/pia-strategic-stocks -term/reserves
Who sets petrol prices? -> guide/pia-fuel-and-gas-prices
What is the penalty for flaring gas? -> guide/pia-gas-flaring
What is the duration of a mining lease? -> guide/pia-licence-and-lease-duration
Is this a government website? -> guide/about-independence
How do I report a mistake? -> guide/about-corrections
When is the royalty return due? -> event/annual-royalty-return|monthly-royalty-return
When is the annual flaring report due? -> event/annual-flaring-report|nmdpra-annual-flaring-report
When does registration for the 2026 licensing round close? -> event/licensing-round-2026-registration-closes
When must I renew my NMDPRA licence? -> event/nmdpra-licence-renewal body/nmdpra
When are bids due? -> event/licensing-round-2026-bid-submission
`;
