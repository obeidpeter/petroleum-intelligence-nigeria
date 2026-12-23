// Ordinary English words of four letters and more. None of them is taken for a misspelt name, so
// "affair" stays "affair" and is not read as "affairs". Words of names, of the other lists and of
// the texts in data/ are known without being here. Endings such as -s, -ed and -ing are worked out.
//
// When a question is read wrongly because an ordinary word was "corrected", add that word.

export const commonWords: readonly string[] = `
able accept access accident account accurate achieve across action activate active activity actor
actual added address admin administrator admit adult advance advice advise affair affect afford
afraid africa african again against agent agree ahead airport alarm album alert align alignment
alike alive allocate allow almost alone along already also alter although amaze ambition america
american amid among ancient anger angle angry animal announce another answer anybody anyone anything
anyway anywhere apart apology appeal appear apple applied apply appoint approach approve area arena
argue argument arise army arrange arrest arrive article artist ashamed aside asleep aspect assess
asset assign assist associate assume assure atlantic attach attack attempt attend attitude attract
auction audience audit aunt author authorise authorize auto avoid await awake award aware away awful
axis baby back backward badly balance ball ballot band bank banner barely bargain barrel barrier
base basic basin basis basket batch bath battery battle beach bean bear beat beauty became because
become beef been beer begin begun behave behind being belief believe bell belong beloved belt bench
bend beneath benefit beside best better beyond bias bicycle bigger bill billion bind bird birth
birthday bitter black blade blame blank blast bleed blend bless blind block blood blow blue board
boat body bogus boil bold bomb bond bone bonus book boom boost boot border bore born borrow both
bottle bought bound bowl boxed branch brand brave bread break breath breathe breed brick bride
bridge brief bright bring broad broke broken brother brought brown brush budget buffer build built
bulk bull bullet bump bunch bundle burden burn burnt burst bush business busy butter button buyer
buying cabinet cable cake call calm came camera camp campaign campus canada canal cancel cancer
capable capacity capita capital captain capture carbon card care careful cargo carry cart case cash
cast castle casual catch categorise category cater cattle caught cause caution cease ceiling cell
cement census central centre ceremony certain chain chair chairman chamber champion chance change
channel chapter charge charity charts chase chat cheap cheat check cheer cheese chemical chemist
chest chicken chief child children china chinese choice choose chose chosen church circle circuit
citizen city civil claim class classic clean clear clerk clever click client climate climb clinic
clock close cloth cloud club coach coal coast coat cocoa code coffee coin cold collapse collect
collector college colour column combat combine come comfort command comment commerce commit common
company compensate compete competition competitor compilation compile complain complete complex
comply compose composition comprise computation compute computer concept concern conclude conclusion
concrete conduct confirm conflict confuse congress connect consent consider consist constant consult
consumer contact contain containment content contest context continent continue contract contradict
contrary contrast contributor control convention conversation convert convey convince cook cool
cooperate cooperation cope copper copy cores corn correct correction corridor corrupt cost cottage
cotton couch cough council counsel count counter country county couple courage course court cousin
cover crack craft crash crazy cream create creative creature credit creditor crew crime criminal
crisis criteria critic critical crop cross crowd crucial cruel cruise crush culture curious currency
curse curtain curve custody custom cycle daddy dairy damage damp dance danger dare dark data
database date daughter dave dawn dead deadline deal dealt dear death debate debt decade decent
decide decision deck declare decode dedicate deed deem deep defeat defect defence defend deficit
define definite degree delay delegate delete deletion deliver demand deny depart depend deposit
depot deprecate depreciate depth deputy derive descend describe desert deserve design desire desk
despite destroy destruction detail detect detector determine develop device devote dialogue diary
dies diesel diet differ digital dinner diploma direct direction director dirt dirty disagree
disaster discount discover discuss disease dish dismiss disorder display dispute distance distant
distinct district disturb dive divide division doctor document dollar domain dominate donate done
door dose doubt down draft drag drain drama dramatic draw drawn dream dress drew drink drive driven
drove drug drum duck dump during dust duty dying dynamic each eager earliest early earn earth ease
easier easily east eastern easy eaten eats economic economy edge edit edition editor educate effect
effort eight eighteen eighty either elder elect election electric element elephant eleven eligible
else email embassy embrace emerge emission emotion emphasis empire employ employee empty enable
endorse endorsement enemy energy enforce engage engine england english enhance enjoy enormous enough
ensure enter entire entitle entrance entry epidemic equal equip equity equivalence equivalent error
escape essay estate estimate ethnic europe european evaluate even event ever every everyday everyone
eviction evidence evil evolve exact exam examine example except excess exchange excite exclude
excuse execute execution exercise exhaust exhausted exhibit exist exit expand expect expense expert
expiration expire explain explode exploit explore export expose exposure express extend extent
external extra extract extreme eyes fabric face facilitate facility fact factor factory faculty fade
fail failure faint fair faith fake falk fallen false fame familiar family famous fancy fare farm
fashion fast fatal fate father fault favour fear feature feed feel feet fellow felt female fence
ferry fertile festival fetch fever fibre fiction field fierce fifteen fifth fifty fight file fill
film filter final finance find fine finger finish fire firm fiscal fish five fixed flag flake flame
flash flat flavour fled fleet flesh flew flexible flight float flood floor flour flow fluid flying
focus fold folk follow food fool foot football forbid force foreign forest forever forget forgive
forgot fork form formal format formula forth fortune forty forum forward foster fought found four
fourteen fraction fractional frame france fraud free freedom freeze freight french frequent fresh
friday friend front frozen fruit fuel fulfil full fully function fund funny further future gain
gallon game gang garage garden garment gate gather gave gear gender general generate generous gentle
genuine geometry german germany ghana ghost giant gift girl given glad glass global glory glove goal
goat goes going gold golden gone good govern governor grab grace grade gradual graduate graft grain
grand grant graph grass grateful grave great green greet grey grid grief gross ground group grow
grown grunt guard guess guest guide guilty guinea gulf habit hair half hall hand handle hang happen
happy harbour hard hardware harm harsh harvest hate haven hazard head headline heal health healthy
heap hear heard heart heat heaven heavily heavy hectare height held hell hello help helpful hence
herself hidden hide high highway hill himself hire history hold hole holiday hollow holy home honest
honey honour hope horizon horrible horse hospital host hostel hotel hour house however huge human
humble humour hundred hungry hunt hurry hurt husband hydrogen idea ideal identify identity idle
ignore illegal illness image imagine impact imply import impose impress improve inch incident
incidental include income indeed independence india indian indicate induce industry inform informal
inherit initial initialise initiate injure injury inland inner innocent input inquire inquiry insect
insert insertion inside insight insist inspect inspector inspire install instance instant instead
instruct insure integrate intend intense intention intentional interact intercept interest interface
interior internal internet interval into invade invent inventory invert invest investor invite
involve iran iraq iron island isolate issue italian italy item itself ivory jacket jail japan
japanese jealous jersey jesus jewel join joint joke journal journey judge judgment judicial juice
jump jungle junior junk jury just justice justify keen keep kept kettle kick kidnap kill kilogram
kind king kingdom kiss kitchen knee knew knife knock know known kuwait label labour lack ladder lady
laid lake lame lamp land landlord lane language laptop large last lately latent later latter laugh
launch laundry lawful lawyer layer lazy lead leaf league leak lean learn lease least leather leave
lecture left legacy legal leisure lend length lens less lesson letter level liable liberty library
libya licence lied life lifetime lift light like likewise limit line link lion liquid list listen
literary little live load loan lobby local locale locate location lock logic logical logo london
lone lonely long look loose lord lorry lose lost loud love lower loyal luck lucky lunch lung luxury
lying machine made magazine magic magnet mail main mainland maintain major majority make malaria
male mall manage mandate manner manual many marble marco margin marginal marine mark market marriage
married marry martin mask mass massive master match mate material matter mature maybe mayor meal
mean meant measure meat mechanic medal media medical medicine medium meet member memory mental
mention menu merchant mere merge merit mess message metal meter method metre mexico middle midnight
might migrant migrate mild mile military milk mill mind mine mineral minister ministry minor
minority minus minute miracle mirror misery miss missile mission mistake mister mixed mixture mobile
mode model moderate modern modify moment monday money monitor monkey monster monty moon moral more
moreover morning morocco mortgage mosque most mother motion motive motor mount mountain mouse mouth
move movement movie much multiple multiply murder muscle museum mushroom music musical muslim must
mutual myself mystery myth nail naked name narrow nasty nation native natural nature naval near
nearby neat neck need negative neglect neither nephew nerve nervous nest network neutral never newly
news next nice nigerian night nine nineteen ninety nobody noise noisy none nonsense noon normal
north northern norway nose notable notation note nothing notice notify notion novel november nowhere
nuclear number numerous nurse oath obey object observe obtain obvious occasion occupation occupy
occur ocean odds offence offend offer office official offset often okay older olive online only onto
opal open operate operator opinion opponent oppose opposite option orange order ordinary organ
organic organise origin original other ought outcome outdoor outer outline outlook outside outsider
oven over overall overcome overhead overlook overseas oversee owed owner oxygen pace pack package
packet page paid pain painful paint pair palace pale palm panel panic paper parade parent parity
park part partial particle partner party pass passage passion passive passport past pasta paste
patch path patience patient pattern pause pave payable payment peace peaceful peak pear penalty
pencil pension people pepper perceive percent perfect perform perhaps period permit persist person
personal persuade petition petty phase phone photo phrase physical piano pick picture piece pilot
pink pioneer pipe pipeline pirate pitch place plain plan plane planet plant plastic plate platform
play plead pleasant please pleasure plenty plot plug plus pocket poem poet poetry point poison pole
police policy polish politics poll pond pool poor pope popular port portable portion portrait
position positive possess possible possibly post postpone potato pound pour poverty powder power
powerful practical practice practise praise pray preach precede precious precise precision predict
prefer preference pregnant premium prepare presence present preserve presidency press pressure
pretend pretty prevent previous price pride priest primarily primary prime prince princess print
prior priority prison privacy private prize probable probably problem proceed process produce
product profile profit program progress project promise promote promotion prompt proof proper
property proportional proposal propose prospect prospective protect protein protest proud prove
provide province provision provoke public publish pull pump punish purchase pure purple purpose
pursue push putting qatar qualifier qualify quality quantify quantity quarry quarter queen query
question queue quick quiet quit quite quota quote rabbit race racial radar radical radio rail
railway rain raise rally ranch random rang range rank rapid rare rate rather ratio rational reach
react reaction reactor read readily ready real realise reality realm rear reason rebel rebuild
recall receipt receive recent recession recipe reckon record recover recovery recruit recycle reduce
reef refer reflect reform refuge refugee refusal refuse regard regime region regional register
regret regular regulate reject relate relation relative relax release relevant reliable relief
relieve religion rely remain remark remedy remember remind remote removal remove renew rent repair
repeat replace reply report republic request require rescue research resemble resent reserve
resident resign resist resolve resort resource respect respective respectively respond response rest
restore restrict result resume retail retain retire retirement retreat return reveal revenue reverse
review revise revive reward rhythm rice rich ride ridge right rigid ring riot ripe rise risen risk
risky rival river road roar rock rocket role roll roman romantic roof room root rope rose rotate
rough round route routine royal rubber rubbish ruin rule rumour rural rush russia russian sack
sacred saddle safe safety said sail sailor saint sake salad salary salt same sample sanction sand
satisfy saturday sauce saudi save scale scan scandal scarce scatter scenario scene schedule scheme
scholar school science scope score scrap scream screen screw script seal search seat second secret
section sector secure security seed seek seem seen segment seize seldom select self sell senate
senator send senegal senior sense sensible sent sentence separate sequence sergeant series serious
servant serve service session settle seven seventh seventy several severe sewage shade shadow shake
shall shallow shame shape share sharp shed sheep sheer sheet shelf shell shelter shift shim shine
ship shirt shock shoe shoot shop shore short shortage shot should shout show shown shut sick side
sigh sight sign signal silence silent silk silly silver similar simple simply since sincere sing
single sink sister site sixteen sixth sixty size skill skin skirt slave sleep slew slice slide
slight slip slope slow small smart smell smile smoke smooth snake snow soap soccer social society
soft software soil solar sold soldier sole solid solution solve somebody somehow someone somewhat
song soon sorry sort soul sound soup source south southern space spade spain spanish spare spark
speak special species specific specify speech speed spell spend spent sphere spill spin spirit spit
split spoke spoken sponsor spoon sport spot spray spread spring square stable stack stadium staff
stage stair stake stale stall stamp stand standard star stare start state station status statute
stay steady steal steam steel steep stem step stick still stir stock stole stolen stomach stone
stood stop stoppage storage store storm story straight strange strategy stream street strength
stress stretch strict strike string strip strive stroke strong struggle stub stuck student studio
study stuff stupid style subject submit subsidy subtle succeed success such sudden suffer sufficient
sufficiently sugar suggest suit suitable suite summary summer summit sunday sunlight super supplier
support suppose supreme surely surface surgery surplus surprise surround survey survival survive
survivor suspect suspend sustain swear sweat sweep sweet swell swift swim swing switch sword symbol
sympathy symptom syndrome system table tack tackle tactic tail take taken tale talent talk tall tank
tape target tariff task taste taught taxation taxi teach team tear teenager teeth tell temple tempt
tenant tend tense tent term terminal terminate terrible terror test testify text than thank that
theatre theft their them theme then theory therapy there thereby these they thick thief thin thing
think third thirteen thirty this thorough those though thought thousand thread threat threaten three
threw throat through throw thrown thumb thunder thursday thus ticket tide tidy tight till timber
time tiny tired tissue title toast tobacco today together toilet told tolerate tomato tomorrow tone
tongue tonight took tool tooth topic torn toss total touch tough tour tourist toward tower town
toxic trace track tractor trade tradition traditional traffic tragedy trail train transfer transform
transformation transit transitional translate translation transmit transpose trap travel tray
treasure treasury treat treaty tree trend trial tribe tribunal trick trigger trillion trip troop
tropical trouble truck true trust truth trying tube tuesday tunnel turbine turkey turn turnover
twelve twenty twice twin twist type typical tyre ugly ultimate unable uncle under undergo unfair
uniform union unique unit unite universe unknown unless unlike until unusual update upgrade upon
upper upset urban urge urgent usage used useful useless user usual utility utterly vacant vacuum
valid validate validation valley valuable value valve vanish variable variant variety various vary
vast vehicle vendor venture venue verb verdict verify version versus vertical very vessel veteran
vice victim victory video view village violate violence violent virtual virtue virus visa visible
vision visit visitor visual vital vitamin voice volcano volume voluntarily voluntary vote wage waist
wait wake walk wall wander want warm warn warrant wash waste watch water wave weak weakness wealth
wealthy weapon wear weather website wedding weed week weekend weigh weight welcome welfare well went
were west western whatever wheat wheel whenever whereas wherever whether while whisper white whoever
whole whom whose wide widow width wife wild wildcard will wind window wine wing winner winter wipe
wire wireless wisdom wise wish with withdraw within without witness woman women wonder wood wooden
wool word wore work workshop world worried worry worse worship worst worth would wound wrap wrist
write written wrong wrote yard yeah year yellow yield young your yourself youth zero zone
`
  .trim()
  .split(/\s+/);

/**
 * Companies and countries that visitors ask about and that need not have a record here. Without
 * this list, "Oando" would be read as the state "Ondo".
 */
export const otherNames: readonly string[] = `
addax agip aiteo algeria amni angola aradel azule belemaoil cameroon chad chevron conocophillips
conoil eland eni equinor eroton exxon exxonmobil famfa gabon ghana heirs indorama kenya lekoil libya
midwestern mobil mozambique nembe newcross norway oando petrobras presco qatar renaissance sahara
savannah senegal seplat shell sinopec sterling tanzania totalenergies uganda venezuela waltersmith
`
  .trim()
  .split(/\s+/);
