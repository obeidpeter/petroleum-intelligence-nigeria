// Questions about map records, states and the map itself, each with the answer worked out by hand from
// data/ before the code that gives it. One line is one question:
//
//   question -> records | words of the title | words anywhere in the reply; more words
//
//   dangote          a map record the reply is about
//   state/rivers     another record or place, by "kind/id"
//   -port-harcourt   one it must not be about
//   refused          first word: the reply must be a refusal. It may name records all the same
//   none             first word: no answer may be given, by whatever kind of reply
//   {capacity}       the capacity of the first record, as data/ has it, with its unit
//   {count}          how many map records the reply is about
//
// A list names the records that have to be there, and tests/unit/assistant/intents/places.test.ts
// compares the whole list with data/. Texts stand in the records word for word, so a line that fails
// after a change of a record needs the new words.

export const whereQuestions = `
Where is the Koko refinery? -> aipcc-koko-refinery | Koko, Delta | not surveyed
where egbin dey? -> egbin-power-station | Ijede, Ikorodu, Lagos | about 3 km to the west
Which state is Sapele gas plant in? -> sapele-gas-plant -sapele-power-station-steam | Delta | Sapele town
Azura power plant location -> azura-edo-power-station | Ihovbor, Edo
Is Agbami onshore or offshore? -> agbami | offshore | The field itself is not surveyed
Where can I find the Rainoil depot in Calabar? -> rainoil-calabar-depot -rainoil-oghara-depot | Calabar Free Trade Zone, Cross River
Soku gas plant, which state -> soku-gas-plant | Rivers
Which states does OB3 cross? -> ob3 -akk | Rivers, Delta and Edo | not a surveyed route
Through which states does ELPS pass -> escravos-lagos-pipeline-system | Delta, Ondo, Ogun and Lagos | which none of the listed sources confirms
Is the Oyo field in Oyo State? -> oyo-field | offshore | The field is not in Oyo State
Where exactly is the Erha FPSO? -> erha-fpso | Offshore, in deep water off the western Niger Delta | Placed by hand
GPS coordinates of the Port Harcourt refinery -> refused port-harcourt | no surveyed position | It is not a surveyed point
What are the coordinates of Bonga? -> refused bonga | no surveyed position | Placed by hand
Is Dangote refinery in Ogun or Lagos? -> dangote | Lagos | Lekki Free Zone
Location of Uquo gas plant -> uquo-gas-plant | Uquo, Akwa Ibom | gives no position for the plant
Where is Geregu power plant? -> geregu-i-power-station geregu-ii-power-station-nipp | Ajaokuta, Kogi | Geregu I Power Station; Geregu II Power Station
Is the Kaduna refinery in Kano? -> kaduna-refinery | Kaduna
Where is Maiduguri power plant sited? -> maiduguri-emergency-power-plant | Maiduguri, Borno | Baga Road
address of NIPCO Apapa terminal -> nipco-apapa-terminal | Dockyard Road, Apapa, Lagos
Whereabouts is NLNG Train 7? -> nlng-train-7 | Bonny Island, Rivers
Which state get Alaoji power plant -> alaoji-power-station-nipp | Abia
Olokola LNG is in which state? -> olokola-lng | Ogun and Ondo
Is Cawthorne FSO in Rivers State? -> cawthorne-fso | offshore | in no state
show me Ughelli power station on the map -> ughelli-delta-power-station | | Ughelli, Delta
wher is suleja depo -> suleja-products-depot | Suleja, Niger State
What is the exact position of Soku gas plant? -> refused soku-gas-plant | no surveyed position | Placed at Soku town
Does the AKK pipeline go through Niger State? -> akk | Kogi, Federal Capital Territory, Kaduna and Kano | which the source does not mention
Where is OPAC? -> opac-refinery | Umuseti, Ndokwa West, Delta
location of qua iboe terminal please -> qua-iboe-terminal | Ibeno, Akwa Ibom | tankers load at sea
Where is the African Refinery? -> african-refinery-port-harcourt | Alesa Eleme, Rivers | the two share a site
Is Okoro field onshore or offshore? -> okoro | Offshore, in shallow water
Is Stubb Creek on land or at sea? -> stubb-creek | onshore | do not give the position
which side Omotosho power station dey -> omotosho-i-power-station omotosho-ii-power-station-nipp | Omotosho, Ondo
What town is the Greenville LNG plant in? -> greenville-lng-rumuji | Rumuji, Rivers
Where are the Warri and Kaduna refineries? -> warri-refinery kaduna-refinery -port-harcourt | | Warri area, Delta; Kaduna, Kaduna State
`;

export const statusQuestions = `
Is Dangote refinery working? -> dangote | operating, as of 30 November 2026 | reports it running
is warri refinery working now -> warri-refinery | not running, as of 30 November 2026 | not producing in November 2026
Has NLNG Train 7 started? -> nlng-train-7 | under construction, as of 14 December 2026 | commissioning is planned for 2027
Is Okwok field producing? -> okwok | planned, as of 31 December 2025 | calls it undeveloped
KRPC dey work? -> kaduna-refinery | not running, as of 30 November 2026 | not producing in November 2026
Is Olokola LNG built? -> olokola-lng | planned, as of 14 December 2026 | late 2028
status of OB3 -> ob3 | operating, as of 14 December 2026 | completing it in August 2026
Is the Duport refinery open? -> duport-refinery | not running | shut down in every month from January to November 2026
Omoku power station dey work? -> omoku-power-station omoku-ii-power-station-nipp | | Omoku I Power Station: operating, as of 30 June 2026; Omoku II Power Station (NIPP): status not stated
Is Afam power station running? -> afam-power-station-i-to-v afam-vi-power-station | | very little of its installed capacity
is otakikpo terminal operational -> otakikpo-onshore-terminal | operating
Is Starzs CNG station finished? -> starzs-gas-cng-utorogu | under construction, as of 15 February 2025 | None of the sources listed here says that it has opened
Is the Ilasamaja CNG station open? -> nnpc-cng-ilasamaja | status not stated | says whether it is open today
current state of Ubeta field -> ubeta | under construction, as of 17 September 2024 | Later progress is not shown here
Is Assa field still shut in? -> assa | status not stated | shut in during 2003
Has African Refinery started construction in Port Harcourt? -> african-refinery-port-harcourt | planned, as of 9 March 2025 | says that construction has started
Egbema power plant status? -> egbema-power-station-nipp | status not stated | sources disagree
Is gas flowing through the ANOH-OB3 spur line? -> anoh-ob3-spur-line | status not stated | says whether gas flows through it today
are port harcourt and warri refineries working -> port-harcourt warri-refinery | | Port Harcourt Refining Company: not running; Warri Refining and Petrochemical Company: not running
kaduna refinery don start? -> kaduna-refinery | not running
Is the Butane Energy plant in Bauchi running? -> butane-energy-lpg-plant-bauchi -butane-energy-lpg-plant-kaduna | starting up, as of 3 August 2026
Is Ajapa terminal active? -> ajapa-terminal | operating
Has AKK been completed? -> akk | status not stated | counts the project as incomplete
Did the Escravos-Lagos pipeline come back after the explosion? -> escravos-lagos-pipeline-system | operating, as of 29 December 2025 | reported full operation again
Is Azikel refinery still under construction? -> azikel-refinery | under construction, as of 31 October 2025 | Later fact sheets do not mention it
Is the Yoho terminal shut down? -> yoho-terminal | status not stated | none from February to November
is geregu power plant down -> geregu-i-power-station geregu-ii-power-station-nipp | | Geregu I Power Station: operating, as of 30 June 2026
Is the Suleja depot working at the moment? -> suleja-products-depot | status not stated | handling products now
Is Gbarain power station back on the grid? -> gbarain-power-station-nipp | being restored, as of 9 July 2026 | not operational in the second quarter of 2026
Aba power plant functional? -> aba-integrated-power-project | operating, as of 11 September 2026
Is Port Harcourt refinery not working? -> port-harcourt | not running
What is happening at the Koko refinery? -> aipcc-koko-refinery | under construction | still gives February 2025
Abeg is Okono terminal still dey produce? -> okono-terminal | operating
`;

export const whoQuestions = `
Who runs Soku gas plant? -> soku-gas-plant | run by Renaissance Africa Energy | A report of March 2025
Who operates Erha? -> erha | run by Esso Exploration and Production Nigeria | does not run it
who own Edo refinery -> edo-refinery | run by AIPCC Energy | owned by AIPCC Energy
Who owns Dangote refinery? -> dangote | run by Dangote Petroleum Refinery | names no owner
operator of Pennington terminal -> pennington-terminal | no operator named | names the present operator
Who runs the OB3 pipeline? -> ob3 | no operator named
Sapele power station operators -> sapele-power-station-steam sapele-ogorode-power-station-nipp -sapele-gas-plant | | run by Sapele Power Plc; run by Ogorode Generation Company Limited (NDPHC)
which company operates Qua Iboe terminal -> qua-iboe-terminal | run by Seplat Energy Producing Nigeria | the former Mobil Producing Nigeria
who dey manage Ibom power plant -> ibom-power-station | run by Ibom Power Company Limited
Who is the operator of Ebok field? -> ebok | run by Oriental Energy Resources
Is Bonga operated by Shell? -> bonga | run by Shell Nigeria Exploration and Production Company
Does Chevron run the Escravos terminal? -> escravos-terminal | run by Chevron Nigeria
Is Qua Iboe terminal still run by ExxonMobil? -> qua-iboe-terminal | run by Seplat Energy Producing Nigeria
Who owns NLNG? -> nigeria-lng | run by Nigeria LNG Limited | names no owner
who get Azura power plant -> azura-edo-power-station | run by Azura Power West Africa | names no owner
Who owns the Okpai power plant? -> okpai-power-station | run by Oando, for its joint venture with NNPC | held by the joint venture
Who built the Maiduguri power plant? -> maiduguri-emergency-power-plant | | that NNPC built
Who owns Utorogu gas plant? -> utorogu-gas-plant | no operator named | names no owner
Who operates Utapate? -> utapate | run by NNPC Exploration and Production, with Natural Oilfield Services
owner of Trans-Amadi power station -> trans-amadi-power-station | run by First Independent Power Company Limited
Name the operator of Ajapa field -> ajapa | run by Brittania-U Nigeria
Which company runs the Suleja depot? -> suleja-products-depot | run by NNPC (NPSC)
Who owns the FPSO Abigail-Joseph? -> fpso-abigail-joseph-anyala-madu | run by Yinson Production, for FIRST Exploration and Petroleum Development Company | owned by Yinson
Who owns the Conoil depot in Apapa? -> conoil-apapa-depot | run by Conoil
KGG hub belongs to who? -> nedogas-kwale-gas-hub | run by Nedogas Development Company | a joint company of Xenergi and NCDMB
who operate Matsogo -> matsogo | run by Chorus Energy | It is a forecast from December 2024
Who supplies gas to the Bayelsa IPP? -> yenagoa-independent-power-plant | | The joint venture of NNPC and Oando is its only gas supplier
Who runs the Accugas pipeline? -> accugas-pipeline-network | run by Accugas
who is running Olorunsogo NIPP -> olorunsogo-ii-power-station-nipp -olorunsogo-i-power-station | run by Olorunsogo Generation Company Limited (NDPHC)
Operator for Uquo and Stubb Creek fields -> uquo stubb-creek | | run by Frontier Oil; run by Universal Energy Resources
who own greenville lng -> greenville-lng-rumuji | run by Greenville LNG | names no owner
Who operates OML 118? -> bonga bonga-fpso | Shell Nigeria Exploration and Production Company | OML 118
who runs the field in OML 25 -> belema | Renaissance Africa Energy | OML 25
`;

export const capacityQuestions = `
capacity of Dangote refinery -> dangote | {capacity} | NMDPRA uses a lower one
How big is Aba power plant? -> aba-integrated-power-project | {capacity} | The licence in NERC’s list is for less
What's the nameplate capacity of Egbin? -> egbin-power-station | {capacity} | undated page
How many megawatts is Azura power plant? -> azura-edo-power-station | {capacity}
how many barrels per day can Waltersmith refinery refine -> waltersmith-refinery | {capacity} | as NCDMB reports it
OPAC refinery size -> opac-refinery | {capacity}
Capacity of the ANOH gas plant? -> anoh | {capacity} | Design capacity
how much fuel can the NIPCO Apapa terminal store -> nipco-apapa-terminal | {capacity} | 85 million litres
storage capacity of Eterna depot -> eterna-ibafon-depot | {capacity} | on the company’s undated page
What can Pinnacle Lekki hold? -> pinnacle-lekki-terminal | {capacity} | as the operator estimates it
Pinnacle Warri depot how many tonnes -> pinnacle-warri-terminal-and-jetty | {capacity}
capacity Olorunsogo NIPP -> olorunsogo-ii-power-station-nipp | {capacity} | 676 MW net
ughelli power plant capacity in mw -> ughelli-delta-power-station | {capacity} | NERC uses a lower one
Gbarain power plant capacity -> gbarain-power-station-nipp | {capacity} | the plant was not operational
What size is the Calabar power station? -> calabar-odukpani-power-station-nipp | {capacity}
installed capacity of Alaoji -> alaoji-power-station-nipp | {capacity} | The steam turbines are not counted
Kwale gas gathering hub capacity -> nedogas-kwale-gas-hub | {capacity} | not of the gas plant
Southfield gas plant capacity -> southfield-utorogu-gas-plant | {capacity} | Planned capacity
Capacity of Koko refinery -> aipcc-koko-refinery | {capacity} | Planned capacity of all three units
azikel refinery capacity -> azikel-refinery | {capacity} | Planned capacity
How large is the Duport refinery? -> duport-refinery | {capacity}
capacity of okwok terminal -> okwok-terminal | {capacity} | filed in December 2017
What is the design capacity of the Bonny River Terminal? -> bonny -bonny-oil-terminal | {capacity} | Natural gas liquids
Matrix Warri storage capacity -> matrix-warri-terminal | {capacity} | four facilities together
dangote refinary capasity -> dangote | {capacity}
What is the capacity of the Kaduna refinery? -> refused kaduna-refinery | no capacity on this map
Capacity of Afam VI? -> refused afam-vi-power-station | no capacity on this map
How big is Rainoil Oghara depot? -> refused rainoil-oghara-depot | no capacity on this map
what is geregu 1 capacity -> refused geregu-i-power-station | no capacity on this map
What is the storage capacity of the Bonny River Terminal? -> refused bonny | no such capacity on this map
How many barrels a day can Pinnacle Lekki handle? -> refused pinnacle-lekki-terminal | no such capacity on this map
Sapele gas plant capacity -> refused sapele-gas-plant | no capacity on this map | give different figures
What is the capacity of Omoku power station? -> omoku-ii-power-station-nipp omoku-power-station | | Omoku II Power Station (NIPP); no capacity on this map
`;

export const whenQuestions = `
When was the ANOH spur line commissioned? -> anoh-ob3-spur-line | commissioned on 15 May 2024
When did Egina field start production? -> egina | Production began in 2018
When did Akpo field come on stream? -> akpo | It started up in 2009
When was OB3 completed? -> ob3 | completing it in August 2026 | commercial gas transport began in September 2026
When did Warri refinery shut down? -> warri-refinery | shut since 25 January 2025
When did Port Harcourt refinery restart? -> port-harcourt | restarted in November 2024 | shut since 24 May 2025
what month did PHRC shut -> port-harcourt | shut since 24 May 2025
When was the Bauchi LPG plant commissioned? -> butane-energy-lpg-plant-bauchi | opening on 3 August 2026
When was Maiduguri power plant opened? -> maiduguri-emergency-power-plant | opened on 2 March 2023
When did Belema restart? -> belema | restarted on 16 January 2026
when awoba field restart -> awoba | restarted on 13 April 2024
When will AKK get to Kano? -> akk | deliveries to Kaduna and Kano in 2027
When will Olokola LNG take FID? -> olokola-lng | investment decision in late 2028 | began in 2005 and has stalled before
When did UTM FLNG take FID? -> utm-floating-lng | final investment decision on 22 December 2026 | None of the sources listed here says that construction has started
When did Utapate field start producing? -> utapate | production started in May 2024
When was the first export cargo from the Cawthorne FSO? -> cawthorne-fso | first export cargo of Cawthorne crude on 5 April 2026
When was the Ilasamaja CNG station commissioned? -> nnpc-cng-ilasamaja | in May 2024 | says whether it is open today
When was the groundbreaking of the Southfield gas plant? -> southfield-utorogu-gas-plant | groundbreaking in April 2026
When did Waltersmith refinery open? -> waltersmith-refinery | opened in November 2020 | in April 2026
what year was Oredo gas plant inaugurated -> oredo-gas-plant | inaugurated in December 2020
When did Amenam start producing? -> amenam-kpono | in production since 2003 | undated
When did Akpo West start? -> akpo-west | start of production on 7 February 2024
When did Ofon come on stream? -> ofon | came on stream in 1997
When did Ikike production begin? -> ikike | production began in July 2022
When was the Otakikpo terminal commissioned? -> otakikpo-onshore-terminal | reported in July 2025 that it had been commissioned
When will the Starzs CNG station be commissioned? -> starzs-gas-cng-utorogu | commissioning was planned for the first quarter of 2026 | None of the sources listed here says that it has opened
When will the Port Harcourt refinery repairs begin? -> port-harcourt | planned for early 2027
When did construction of the NLNG Train 7 finish? -> nlng-train-7 | under construction | commissioning is planned for 2027
When was the fire at Gbarain power station? -> gbarain-power-station-nipp | A fire in November 2020
When did Greenville LNG start? -> refused greenville-lng-rumuji | no date for this
When was the Dangote refinery commissioned? -> refused dangote | no date for this
When was Egbin built? -> refused egbin-power-station | no date for this
`;

export const aboutQuestions = `
OB3 -> ob3 | | joins the eastern and western gas networks; Rivers State to Edo State, through Delta State
What is AKK? -> akk | | A gas pipeline from Ajaokuta to Kano
tell me about Olokola LNG -> olokola-lng | | A proposed LNG plant
what is EGTL -> escravos-gas-to-liquids-plant | | turns natural gas into liquid products
What do you know about Brass terminal? -> brass-river-oil-terminal | | held by a joint venture
info on Escravos gas plant -> escravos-gas-plant -escravos-gas-to-liquids-plant | | does not name an operator
Bonga South West -> bonga-south-west-aparo -bonga | | final investment decision
Details of Sea Eagle -> sea-eagle-fpso-ea | | at the EA field
I want to know about the Trans Amadi power plant -> trans-amadi-power-station | | A gas-fired power station in Port Harcourt
Describe the Edo refinery -> edo-refinery | | owned by AIPCC Energy
abeg tell me about Egbin -> egbin-power-station | | A steam power station with six units
What was the former name of Ebendo field? -> ebendo-obodeti | | formerly called Obodugwa/Obodeti
Which lease is Erha field in? -> erha | | OML 133
Is AHL the same as ANOH? -> ahl anoh | separate records | Ohaji/Egbema
What is the difference between NLNG and Train 7? -> nigeria-lng nlng-train-7 | separate records | has its own record
What is QIT -> qua-iboe-terminal | | crude oil and condensate export terminal
Does Egbin burn fuel oil? -> egbin-power-station | | can also burn fuel oil
What does the Oredo gas plant do? -> oredo-gas-plant | | A gas and LPG plant
Which customers does the Accugas pipeline serve? -> accugas-pipeline-network | | the Calabar power station and the Mfamosing cement plant
Is the Aba power plant on the national grid? -> refused aba-integrated-power-project | the record does not say | its own distribution network
How many trains does NLNG have? -> none nigeria-lng
Which FPSO is at Bonga field? -> bonga-fpso -bonga-south-west-aparo | Bonga FPSO | floating production, storage and offloading vessel
What vessel serves the Okoro field? -> refused okoro | the record does not say
Which terminal is for Otakikpo field? -> otakikpo-onshore-terminal | Otakikpo Onshore Terminal
Which plant treats gas from Uquo field? -> uquo-gas-plant | Uquo gas processing plant
Edo refinery and Koko refinery -> edo-refinery aipcc-koko-refinery | | A modular refinery at Ologbo; three units at Koko
wetin be Nedogas -> nedogas-kwale-gas-hub | | gathers gas from fields around Kwale
Where does AKK get its gas from? -> none akk
What did Tamara Tokoni do? -> tamara-tokoni-oyo | | none of the listed sources confirms that a vessel of that name is there now
Rumuji LNG -> greenville-lng-rumuji | | set up to supply buyers inside Nigeria
Azura -> azura-edo-power-station | | An open-cycle gas power station
Is the Southfield plant the same as Utorogu gas plant? -> southfield-utorogu-gas-plant utorogu-gas-plant | separate records | are separate projects close by
`;

export const placeQuestions = `
Refineries in Edo -> edo-refinery duport-refinery state/edo -aipcc-koko-refinery | 2 refineries on this map in Edo
depots in Cross River state -> rainoil-calabar-depot | Rainoil Calabar depot | the only fuel or LPG depot on this map in Cross River
gas plants in Bayelsa -> gbaran-ubie-gas-plant | Gbaran-Ubie gas plant
Power stations in Rivers? -> afam-power-station-i-to-v afam-vi-power-station notore-onne-power-plant omoku-ii-power-station-nipp omoku-power-station trans-amadi-power-station -egbema-power-station-nipp | 6 gas power stations on this map in Rivers
What is in Imo State? -> anoh anoh-ob3-spur-line assa ibigwe egbema-power-station-nipp waltersmith-refinery state/imo | 6 records on this map in Imo
anything in Katsina? -> butane-energy-lpg-plant-katsina | Butane Energy LPG plant, Katsina
What do you have for Sokoto? -> refused state/sokoto | No record on this map in Sokoto | may still exist
Is there an oil field in Abia? -> oza | Oza field
Are there pipelines in Ogun? -> escravos-lagos-pipeline-system west-african-gas-pipeline -ob3 | 2 pipelines on this map in Ogun
LNG plants in Rivers -> greenville-lng-rumuji nigeria-lng nlng-train-7 -utm-floating-lng | 3 LNG plants on this map in Rivers | NLNG Train 7: Bonny Island, Rivers State. Under construction
CNG stations for Lagos -> nnpc-cng-ilasamaja | NNPC CNG station, Ilasamaja
terminals in Delta State -> escravos-terminal forcados-oil-terminal | 2 terminals and floating units on this map in Delta | Offshore facilities are listed under no state
Is there a refinery in Kano or Kaduna? -> kaduna-refinery | the only refinery on this map in Kano or Kaduna
terminals in Akwa Ibom -> qua-iboe-terminal -utapate-terminal -odudu-terminal | Qua Iboe Terminal: the only terminal or floating unit on this map in Akwa Ibom | Offshore facilities are listed under no state
what facilities are in the south east -> oza alaoji-power-station-nipp aba-integrated-power-project anoh enugu-products-depot -port-harcourt | on this map in the South East | Abia, Anambra, Ebonyi, Enugu and Imo
power plants in the north -> maiduguri-emergency-power-plant geregu-i-power-station gwagwalada-independent-power-plant -egbin-power-station | 4 gas power stations on this map in the north
depots in north west -> butane-energy-lpg-plant-kaduna butane-energy-lpg-plant-katsina -butane-energy-lpg-plant-bauchi | 2 fuel and LPG depots on this map in the North West
Refineries in the South-South -> warri-refinery port-harcourt azikel-refinery edo-refinery -dangote -waltersmith-refinery | on this map in the South South
Is there a refinery in the south west? -> dangote | Dangote Petroleum Refinery | the only refinery on this map in the South West
offshore terminals -> abo-fpso bonga-fpso okwok-terminal -bonny-oil-terminal -forcados-oil-terminal | 22 terminals and floating units on this map at sea
onshore fields in Nigeria -> assa belema uquo -bonga -yoho | 18 oil and gas fields on this map on land
Which gas plants are in Delta and Edo? -> ahl oben-gas-plant oredo-gas-plant sapele-gas-plant -anoh | on this map in Delta or Edo
Which states have refineries? -> dangote kaduna-refinery waltersmith-refinery azikel-refinery | refineries on this map are in 7 states | Bayelsa, Delta, Edo, Imo, Kaduna, Lagos and Rivers
What infrastructure is around Kwale? -> ahl nedogas-kwale-gas-hub opac-refinery -umusadege | whose record names Kwale
fuel depot in Apapa -> 11-plc-apapa-terminal conoil-apapa-depot nipco-apapa-terminal mrs-apapa-terminal -rainoil-ijegun-depot -pinnacle-lekki-terminal | whose record names Apapa
power plant for Ajaokuta -> geregu-i-power-station geregu-ii-power-station-nipp -omotosho-i-power-station | whose record names Ajaokuta
What is on Bonny Island? -> nigeria-lng nlng-train-7 bonny-oil-terminal | whose record names Bonny
gas processing plants in the Niger Delta -> ahl gbaran-ubie-gas-plant oben-gas-plant | on this map in the Niger Delta | Abia, Akwa Ibom, Bayelsa
refinery in Umuahia -> none
fuel depots outside Lagos -> suleja-products-depot enugu-products-depot matrix-warri-terminal -conoil-apapa-depot | 9 fuel and LPG depots on this map outside Lagos
which pipelines pass through Edo -> ob3 | Obiafu–Obrikom–Oben pipeline
wetin dey Kogi for the map -> akk ajaokuta-small-lng a4e-cng-ajaokuta geregu-i-power-station state/kogi | 5 records on this map in Kogi
Is there any refinery in Ogun State? -> refused state/ogun -dangote | No refinery on this map in Ogun | may still exist
refinries in delta -> warri-refinery opac-refinery aipcc-koko-refinery | 3 refineries on this map in Delta
Show CNG and LNG plants in Kogi -> none
fields in OML 118 -> bonga -ebok | Bonga field | OML 118
Which fields are in OML 67? -> ebok okwok | 2 oil and gas fields on this map whose record names “OML 67”
`;

export const listQuestions = `
How many depots are on the map? -> suleja-products-depot conoil-apapa-depot | 19 fuel and LPG depots on this map | Selected facilities
number of offshore fields -> bonga abo -uquo | 20 oil and gas fields on this map at sea
how many power plants una get for Delta -> okpai-power-station ughelli-delta-power-station | 4 gas power stations on this map in Delta
Which refineries are working? -> dangote edo-refinery opac-refinery aradel-refinery waltersmith-refinery -port-harcourt -kaduna-refinery | 5 of the 12 refineries on this map are recorded as operating | 30 November 2026
refineries under construction -> aipcc-koko-refinery azikel-refinery -african-refinery-port-harcourt | 2 of the 12 refineries on this map are recorded as under construction
Which refineries are not working? -> port-harcourt warri-refinery kaduna-refinery duport-refinery -dangote | | Not running; Not running; Planned
What projects are planned? -> olokola-lng utm-floating-lng okwok a4e-cng-ajaokuta -dangote | 7 of the 162 records on this map are recorded as planned
which pipelines are operating -> ob3 west-african-gas-pipeline accugas-pipeline-network -akk | 5 of the 9 pipelines on this map are recorded as operating | The status is not stated for 2 of the 9; does not mean closed
pipelines being built -> escravos-odidi-pipeline odidi-warri-expansion-pipeline -akk | 2 of the 9 pipelines on this map
Seplat plants -> oben-gas-plant sapele-gas-plant oso-gas-plant | Oben gas plant; Oso gas processing plant | A Seplat Energy gas plant in the OML 41 lease
Which fields does Seplat operate? -> yoho -oso-gas-plant | Yoho field | run by Seplat Energy Producing Nigeria
Which depots does NNPC run? -> suleja-products-depot enugu-products-depot -conoil-apapa-depot | 2 fuel and LPG depots on this map run by NNPC
TotalEnergies fields -> akpo egina ofon ubeta -bonga | on this map run by TotalEnergies
What does Renaissance operate? -> soku-gas-plant belema forcados-oil-terminal bonny-oil-terminal sea-eagle-fpso-ea -bonga | 5 records on this map run by Renaissance
What is the biggest refinery in Nigeria? -> dangote | Dangote Petroleum Refinery has the largest capacity of the 7 refineries on this map that have one | {capacity}; The other 5 may be larger or smaller
largest power plant by capacity -> egbin-power-station | Egbin Power Station has the largest capacity | {capacity}
all refineries but Dangote -> refused
refineries owned by the government -> none
refineries owned by Nigeria -> none
new refineries -> none
Is Escravos a terminal or a field? -> escravos-terminal | Escravos Oil Terminal: the only oil or gas field or terminal or floating unit on this map whose record names Escravos
which company has the most fields -> none
Which is closer to Lagos, Egbin or Azura -> refused egbin-power-station | the record does not say
Compare Dangote and Kaduna refinery -> dangote kaduna-refinery | Dangote Petroleum Refinery: A private refinery | An NNPC refinery at Kaduna
power plants excluding NIPP -> none
all depots except Rainoil -> none
terminals not run by Chevron -> none
which fields are not operated by Shell -> none
Which states have no refinery? -> none
refineries outside Nigeria -> none
depots except those in Lagos -> matrix-warri-terminal -conoil-apapa-depot | 9 fuel and LPG depots on this map outside Lagos
refineries not working in Rivers -> port-harcourt -aradel-refinery | 2 of the 3 refineries on this map in Rivers are recorded as not operating
Any other depot in Lagos? -> conoil-apapa-depot | 10 fuel and LPG depots on this map in Lagos
smallest gas processing plant -> | have the smallest capacity | 200 million standard cubic feet per day
smallest refinery -> duport-refinery | Duport modular refinery has the smallest capacity | {capacity}
top three power plants by capacity -> none
What is the total capacity of the power plants? -> none
oil terminals with highest export -> none
Which state has the most power plants? ->  | Rivers has the most gas power stations on this map: 6 | Afam VI Power Station
modular refineries in Nigeria -> aradel-refinery azikel-refinery duport-refinery edo-refinery opac-refinery waltersmith-refinery -dangote | 6 refineries on this map whose record names “modular refineries”
How many FPSOs do you have? -> agbami-fpso bonga-fpso egina-fpso fpso-abigail-joseph-anyala-madu -bonny-oil-terminal | FPSO
list the gas fields -> ubeta uquo | 38 oil and gas fields on this map
Who operates the refineries in Rivers State? -> port-harcourt aradel-refinery african-refinery-port-harcourt | 3 refineries on this map in Rivers | Run by NNPC Limited; Run by Aradel
Which LNG projects are not finished? -> nlng-train-7 ajaokuta-small-lng olokola-lng utm-floating-lng -nigeria-lng |
List all the LNG plants and their status -> nigeria-lng olokola-lng nlng-train-7 | 6 LNG plants on this map | Planned, as of 14 December 2026
How many pipelines are in your records? -> akk ob3 | 9 pipelines on this map
How many oil fields and terminals do you map? -> bonga bonny | 67 oil and gas fields, and terminals and floating units on this map
operating power stations in Rivers -> trans-amadi-power-station afam-vi-power-station -notore-onne-power-plant -omoku-ii-power-station-nipp | 4 of the 6 gas power stations on this map in Rivers are recorded as operating
CNG stations in Nigeria -> nnpc-cng-ilasamaja starzs-gas-cng-utorogu a4e-cng-ajaokuta | 3 CNG facilities on this map
which refineries does nnpc own -> port-harcourt warri-refinery kaduna-refinery -dangote | 3 refineries on this map run by NNPC | The company that runs a place may not own it
Which depots are open now? -> suleja-products-depot | None of the 19 fuel and LPG depots on this map is recorded as operating | Status not stated
Where are the LNG plants? -> nigeria-lng greenville-lng-rumuji olokola-lng | 6 LNG plants on this map | Bonny Island, Rivers
`;

export const mapQuestions = `
What is on the map? -> | 162 records | Selected facilities
what can I see on your map -> | 162 records
How many facilities are on the map? -> | 162 records
How many records does the map have? -> | 162 records
show me the map -> | 162 records
What kinds of facilities do you map? -> | 162 records | Gas power stations
Everything on your map please -> | 162 records
Do you have a map of oil infrastructure? -> | 162 records
Which layers does the map have? -> | 162 records | CNG facilities
Is the map complete? -> none
Does the map show all refineries in Nigeria? -> none
is every depot in Nigeria on your map -> none
Does your map show every filling station? -> none
Is this a full list of pipelines? -> none
How accurate is the map? -> none
how precise are your map positions -> none
Can I use the map for navigation? -> none
Where do the positions on the map come from? -> none
What does "not stated" mean on the map? -> none
how do you decide a facility is operating -> none
`;

export const otherQuestions = `
How many people work at Dangote refinery? -> none
How much did the Dangote refinery cost? -> none
Is Dangote refinery bigger than Port Harcourt? -> refused dangote | the record does not say | Port Harcourt
Has AKK reached Sokoto? -> refused akk | the record does not say | Sokoto
How far is Bonga from Port Harcourt? -> refused bonga | the record does not say
Does Dangote refinery sell petrol to marketers? -> refused dangote | the record does not say
What is the phone number of Conoil Apapa depot? -> refused conoil-apapa-depot | the record does not say
How far is Suleja depot from Abuja? -> none
how far offshore is Bonga -> none
How much gas did ANOH plant process last month? -> none
How many barrels does Bonga produce? -> none
How much petrol did Dangote refinery make in June? -> none
How much electricity does Egbin generate? -> none
Price of petrol at NIPCO depot -> none
Is Bovas Ibafon depot open? -> none
Where is the Trans Forcados Pipeline? -> none
Where is the Tema refinery? -> none
Refineries in Ghana -> none
How many filling stations are in Lagos? -> none
Which state produces the most oil? -> none
How much oil comes from Rivers State? -> none
Oil production in June 2026 -> none
What does FPSO stand for? -> none
What is a depot? -> none
What is a refinery? -> none
How do I start a depot business in Lagos? -> none
How much does it cost to build a modular refinery? -> none
Who regulates depots? -> none
What licence do I need for a refinery? -> none
Should I invest in Azikel refinery? -> none
Has Shell sold Bonga? -> none
Which refinery is best? -> none
What was the capacity of Dangote refinery in 2024? -> none
Is the Dangote refinery profitable? -> none
Any vacancy at Egbin power plant? -> none
What is the solar power plant in Kano? -> none
How many workers at the depots in Lagos? -> none
Which police stations are in Rivers? -> none
Is Dangote refinery the largest in Africa? -> none
Compare oil production in Rivers and Delta -> none
Did the Dangote refinery explode yesterday? -> none
oil spill at Bonny terminal -> none
How many depots were on the map in 2020? -> none
`;
