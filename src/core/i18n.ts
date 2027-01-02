/**
 * The card's own texts in English and Danish, in Home Assistant's language. Each text is one
 * template with `{name}` placeholders; a text with plural forms picks one by `{n}` with
 * `Intl.PluralRules`. States Home Assistant words are not texts of the card. A text written in the
 * YAML may be one text per language: it is said in Home Assistant's language, whatever that is.
 *
 * @packageDocumentation
 */

import { unmarked } from "./hyphens.ts";

/** A text, or its singular and plural forms. */
type Text = string | { readonly one: string; readonly other: string };

/** Each text in English, then in Danish. */
const TEXTS = {
  // Words said of many things
  justNow: ["just now", "lige nu"],
  minutesAgo: ["{n} min ago", "{n} min siden"],
  hoursAgo: ["{n} h ago", "{n} t siden"],
  unitDays: [
    { one: "day", other: "days" },
    { one: "dag", other: "dage" },
  ],
  unitHours: ["h", "t"],
  unitMinutes: ["min", "min"],
  home: ["Home", "Hjemme"],
  away: ["Away", "Ude"],
  locked: ["Locked", "Låst"],
  unlocked: ["Unlocked", "Ulåst"],
  open: ["Open", "Åben"],
  closed: ["Closed", "Lukket"],
  on: ["On", "Til"],
  off: ["Off", "Fra"],
  pluggedIn: ["Plugged in", "Tilsluttet"],
  unplugged: ["Unplugged", "Ikke tilsluttet"],
  unavailable: ["Unavailable", "Utilgængelig"],
  // A car's pane
  carCharging: ["Charging", "Opladning"],
  carClimate: ["Climate", "Klima"],
  carDoors: ["Doors", "Døre"],
  carCar: ["Car", "Bil"],
  carDefrost: ["Defrost", "Afrimning"],
  carPower: ["Power", "Effekt"],
  carToLimit: ["To the limit", "Til grænsen"],
  carInBattery: ["In the battery", "I batteriet"],
  carSpeed: ["Speed", "Hastighed"],
  carReadyIn: ["Ready in", "Klar om"],
  carWhere: ["Where", "Hvor"],
  carOdometer: ["Odometer", "Kilometertæller"],
  carPerYear: ["Per year", "Om året"],
  carService: ["Service", "Service"],
  carServiceIn: ["Service in", "Service om"],
  carBonnet: ["Bonnet", "Motorhjelm"],
  carBoot: ["Boot", "Bagagerum"],
  carSunroof: ["Sunroof", "Soltag"],
  carDoorFrontLeft: ["front left door", "venstre fordør"],
  carWindowFrontLeft: ["front left window", "venstre forreste rude"],
  carDoorFrontRight: ["front right door", "højre fordør"],
  carWindowFrontRight: ["front right window", "højre forreste rude"],
  carDoorRearLeft: ["rear left door", "venstre bagdør"],
  carWindowRearLeft: ["rear left window", "venstre bageste rude"],
  carDoorRearRight: ["rear right door", "højre bagdør"],
  carWindowRearRight: ["rear right window", "højre bageste rude"],
  carPartsOpen: [
    { one: "{parts} open", other: "{parts} open" },
    { one: "{parts} er åben", other: "{parts} er åbne" },
  ],
  carAllClosed: ["all closed", "alt er lukket"],
  carFull: ["full", "fuld"],
  carChargingAt: ["Charging at {kw} kW", "Oplader med {kw} kW"],
  carChargingUntil: ["Charging at {kw} kW, {to} at {end}", "Oplader med {kw} kW, {to} kl. {end}"],
  carPluggedNotCharging: ["Plugged in, not charging", "Tilsluttet, oplader ikke"],
  carPluggedCableUnlocked: [
    "Plugged in, not charging - the cable is not locked",
    "Tilsluttet, oplader ikke - kablet er ikke låst",
  ],
  carNotPluggedIn: ["Not plugged in", "Ikke tilsluttet"],
  now: ["now", "nu"],
  shortMinutes: ["{n}m", "{n} m"],
  shortHours: ["{n}h", "{n} t"],
  shortDays: ["{n}d", "{n} d"],
  days2: ["{n} d", "{n} d"],
  offline: ["Offline", "Offline"],
  opening: ["Opening…", "Åbner…"],
  closing: ["Closing…", "Lukker…"],
  openPercent: ["Open {p}%", "Åben {p} %"],
  hold: ["Hold", "Hold inde"],
  run: ["Run", "Kør"],
  // The compass of a control
  sideNorth: ["North side", "Nordsiden"],
  sideSouth: ["South side", "Sydsiden"],
  sideEast: ["East side", "Østsiden"],
  sideWest: ["West side", "Vestsiden"],
  sideOther: ["{side} side", "{side}"],
  targetAll: ["All {what}", "Alle {what}"],
  targetAllCount: ["All {n} {what}", "Alle {n} {what}"],
  targetCount: [
    { one: "{n} {one}", other: "{n} {what}" },
    { one: "{n} {what}", other: "{n} {what}" },
  ],
  targetItems: [
    { one: "{n} item", other: "{n} items" },
    { one: "{n} enhed", other: "{n} enheder" },
  ],
  // A room's curtains
  sceneCustom: ["Custom", "Tilpasset"],
  // A device's window
  deviceSwitches: ["Switches", "Afbrydere"],
  deviceControls: ["Controls", "Kontrol\u00adelementer"],
  deviceCommands: ["Commands", "Kommandoer"],
  deviceStatus: ["Status", "Status"],
  deviceSettings: ["Settings and diagnostics", "Indstillinger og diagnosticering"],
  hoursMinutes: ["{h} h {m} min", "{h} t {m} min"],
  minutes: ["{m} min", "{m} min"],
  hours: ["{h} h", "{h} t"],
  daysHours: ["{d} days {h} h", "{d} dage {h} t"],
  inDays: [
    { one: "in {n} day", other: "in {n} days" },
    { one: "om {n} dag", other: "om {n} dage" },
  ],
  none: ["None", "Ingen"],
  yes: ["Yes", "Ja"],
  no: ["No", "Nej"],
  connected: ["Connected", "Tilsluttet"],
  notConnected: ["Not connected", "Ikke tilsluttet"],
  online: ["Online", "Online"],
  // The charger
  evTitle: ["Charging", "Opladning"],
  evCharger: ["Charger", "Lader"],
  chargerError: ["Error", "Fejl"],
  chargerCharging: ["Charging", "Oplader"],
  chargerWaiting: ["Waiting for car", "Venter på bil"],
  chargerDone: ["Done", "Færdig"],
  chargerIdle: ["Idle", "Inaktiv"],
  cableUnlocked: ["Unlocked, can be unplugged", "Ulåst, kan tages ud"],
  cableLocked: ["Locked in the car", "Låst i bilen"],
  todayDate: ["Today, {date}", "I dag, {date}"],
  allCurtainsOf: ["{name}: scenes and all curtains", "{name}: scener og alle gardiner"],
  // The heating window
  heatDay: ["24 h", "24 t"],
  heatWeek: ["7 days", "7 dage"],
  heatMonth: ["30 days", "30 dage"],
  heatYear: ["Year", "År"],
  heatHeating: ["Heating", "Opvarmning"],
  heatLimited: ["Floor-limited", "Gulvbegrænset"],
  heatFloor: ["Floor temp", "Gulvtemp."],
  heatHintHeating: [
    "How many hours each room’s floor heating ran",
    "Hvor mange timer gulvvarmen kørte i hvert rum",
  ],
  heatHintLimited: [
    "Hours a room wanted heat, but its floor was already as warm as it may get",
    "Timer hvor et rum ville have varme, men gulvet allerede var så varmt, som det må blive",
  ],
  heatHintFloor: [
    "Each room’s average floor temperature",
    "Gennemsnitlig gulvtemperatur i hvert rum",
  ],
  running: ["Running", "Kører"],
  paused: ["Paused", "På pause"],
  done: ["Done", "Færdig"],
  readyAt: ["Ready {time}", "Klar kl. {time}"],
  since: ["since {when}", "siden {when}"],
  sinceYesterday: ["since yesterday {time}", "siden i går {time}"],
  air: ["Air", "Luft"],
  temperature: ["Temperature", "Temperatur"],
  floor: ["Floor", "Gulv"],
  setTo: ["Set to", "Indstillet til"],
  humidity: ["Humidity", "Luftfugtighed"],
  heating: ["Heating", "Opvarmning"],
  allValues: ["All values", "Alle værdier"],
  automations: [
    { one: "Automation", other: "Automations" },
    { one: "Automatisering", other: "Automatiseringer" },
  ],
  motionPir: ["PIR", "PIR"],
  motionMmwave: ["mmWave", "mmWave"],
  motionMotion: ["Motion", "Bevægelse"],
  motionPresence: ["Presence", "Til\u00adstede\u00adværelse"],
  // The Music page
  spPlaylists: ["Playlists", "Playlister"],
  spLiked: ["Liked songs", "Sange, du kan lide"],
  spRecent: ["Recently played", "Afspillet for nylig"],
  spAlbums: ["Albums", "Album"],
  spTop: ["Top tracks", "Topnumre"],
  possessiveBare: ["s", "sxz"],
  possessive: ["{name}'s", "{name}s"],
  possessiveApostrophe: ["{name}'", "{name}'"],
  and: ["{list} and {last}", "{list} og {last}"],
  stereo: ["Stereo", "Stereo"],
  playing: ["Playing", "Afspiller"],
  theStereo: ["the stereo", "stereo\u00adanlægget"],
  theGroup: ["the group", "gruppen"],
  stereoIdle: ["On · not playing", "Til · afspiller ikke"],
  stereoTv: ["On · the TV is using it", "Til · fjernsynet bruger det"],
  notPlaying: ["Not playing", "Afspiller ikke"],
  take: ["Take {rooms}?", "Overtag {rooms}?"],
  takeFrom: ["Take {rooms} from {who}?", "Overtag {rooms} fra {who}?"],
  stopsPlayingThere: ["{titles} stops playing there.", "{titles} stopper med at spille der."],
  whatPlaysStops: ["What plays there stops.", "Det, der spiller der, stopper."],
  couldNotReach: [
    "Couldn't reach {name}. Check that it has power.",
    "Kunne ikke få kontakt til {name}. Tjek, at den har strøm.",
  ],
  lessThanMinute: ["less than a minute", "mindre end et minut"],
  days: [
    { one: "{n} days", other: "{n} days" },
    { one: "{n} dag", other: "{n} dage" },
  ],
  seconds: ["{s} s", "{s} s"],
  veryDry: ["Very dry", "Meget tør"],
  dry: ["Dry", "Tør"],
  comfortable: ["Comfortable", "Behagelig"],
  humid: ["Humid", "Fugtig"],
  veryHumid: ["Very humid", "Meget fugtig"],
  veryHigh: ["Very high", "Meget høj"],
  high: ["High", "Høj"],
  fair: ["Fair", "Middel"],
  good: ["Good", "God"],
  lastHour: ["Last hour", "Seneste time"],
  lastDays: ["Last {n} days", "Seneste {n} dage"],
  lastHours: ["Last {n} hours", "Seneste {n} timer"],
  // Warnings
  binsTomorrow: ["Bins tomorrow: {bins}", "Affald i morgen: {bins}"],
  isUnavailable: ["unavailable", "er utilgængelig"],
  partlyUnavailable: ["partly unavailable ({n} of {of})", "er delvist utilgængelig ({n} af {of})"],
  timeLeft: ["{time} left", "{time} tilbage"],
  atMost: ["· max {time}", "· maks. {time}"],
  unknown: ["unknown", "ukendt"],
  today: ["today", "i dag"],
  tomorrow: ["tomorrow", "i morgen"],
  // Buttons and labels
  close: ["Close", "Luk"],
  back: ["Back", "Tilbage"],
  actions: ["Actions", "Handlinger"],
  all: ["All", "Alle"],
  target: ["Target", "Mål"],
  bins: ["Bins", "Affald"],
  binOut: ["Out ✓", "Stillet ud ✓"],
  binMarkOut: ["Mark as out", "Markér som stillet ud"],
  noSignal: ["No signal", "Intet signal"],
  signalOf: ["Signal {n} of {of}", "Signal {n} af {of}"],
  signalUnknown: ["Signal unknown", "Signal ukendt"],
  // Covers
  openAction: ["Open", "Åbn"],
  closeAction: ["Close", "Luk"],
  stopAction: ["Stop", "Stop"],
  turnOnAction: ["Turn on", "Tænd"],
  turnOffAction: ["Turn off", "Sluk"],
  toggleAction: ["Toggle", "Skift"],
  pressAction: ["Press", "Tryk"],
  brightnessAction: ["Light {p} %", "Lys {p} %"],
  holdHint: ["hold", "hold inde"],
  scene: ["Scene", "Scene"],
  scenes: ["Scenes ({n})", "Scener ({n})"],
  moreScenes: ["More scenes ({n})", "Flere scener ({n})"],
  garageDoors: ["Garage doors", "Garageporte"],
  selectGroup: ["Select the group", "Vælg gruppen"],
  other: ["Other", "Andre"],
  select: ["Select", "Vælg"],
  tapCurtains: ["Tap curtains to move them together", "Tryk på gardiner for at flytte dem sammen"],
  selected: [
    "{n} selected · move one, the others follow",
    "{n} valgt · flyt ét, så følger de andre",
  ],
  selectedMixed: [
    "{n} selected · move one, the others follow · a top edge moves only the TDBU ones",
    "{n} valgt · flyt ét, så følger de andre · en overkant flytter kun TDBU-gardinerne",
  ],
  percentOpen: ["{p} % open", "{p} % åben"],
  // A receiver's window
  input: ["Input", "Indgang"],
  mute: ["Mute", "Slå lyden fra"],
  volumeDown: ["Volume down", "Lyd\u00adstyrke ned"],
  volume: ["Volume", "Lyd\u00adstyrke"],
  volumeUp: ["Volume up", "Lyd\u00adstyrke op"],
  media: ["Media", "Medier"],
  receiverDown: [
    "The receiver is not reachable. Wake it with its remote, then try again.",
    "Receiveren kan ikke nås. Væk den med dens fjernbetjening, og prøv igen.",
  ],
  receiver: ["Receiver", "Receiver"],
  allOff: ["All off", "Sluk alt"],
  // A room's panel
  showPanel: ["Show the panel", "Vis panelet"],
  hidePanel: ["Hide the panel", "Skjul panelet"],
  simple: ["Simple", "Enkel"],
  scenesOf: ["Scenes · {room}", "Scener · {room}"],
  searchScenes: ["Search scenes", "Søg i scener"],
  scenesHeading: ["Scenes", "Scener"],
  allScenes: ["All scenes ({n})", "Alle scener ({n})"],
  notOnPicture: ["Not on the picture", "Ikke på billedet"],
  unavailableState: ["unavailable", "utilgængelig"],
  // Warnings
  notDone: ["Not done after all", "Alligevel ikke gjort"],
  markDone: ["Mark as done", "Markér som gjort"],
  details: ["Details ›", "Detaljer ›"],
  warning: ["Warning", "Advarsel"],
  warningsCount: ["Warnings ({n})", "Advarsler ({n})"],
  nWarnings: ["{n} warnings", "{n} advarsler"],
  plusMore: ["+{n} more", "+{n} mere"],
  foldWarnings: ["Fold warnings", "Fold advarsler sammen"],
  fold: ["Fold", "Fold sammen"],
  here: ["Here ({n})", "Her ({n})"],
  nameHeating: ["{name} · heating", "{name} · varmer"],
  // The heating panel
  heatingHistory: ["Heating history", "Varmehistorik"],
  noHistory: ["Couldn't get the history.", "Kunne ikke hente historikken."],
  outdoorAverage: [
    "Outdoor {deg}C average · {n} degree days",
    "Ude {deg}C i gennemsnit · {n} graddage",
  ],
  noHeatingData: ["No heating data in this period", "Ingen varmedata i denne periode"],
  heatingDataFrom: ["Heating data from {date}", "Varmedata fra {date}"],
  allRooms: ["All rooms", "Alle rum"],
  earlier: ["Earlier", "Tidligere"],
  later: ["Later", "Senere"],
  noClimate: ["No climate entities on this tab.", "Ingen klima\u00adentiteter på denne fane."],
  ofTheTime: ["Of the time", "Af tiden"],
  max: ["max", "højst"],
  airAverage: ["Air, average", "Luft, gennemsnit"],
  targetAverage: ["Target, average", "Mål, gennemsnit"],
  floorAverage: ["Floor, average", "Gulv, gennemsnit"],
  floorHighest: ["Floor, highest", "Gulv, højeste"],
  heatChart: ["Temperatures and heating over the period", "Temperaturer og opvarmning i perioden"],
  heatOfHour: ["Heating, of each hour", "Opvarmning, af hver time"],
  heatOfDay: ["Heating, of each day", "Opvarmning, af hver dag"],
  heatOfMonth: ["Heating, of each month", "Opvarmning, af hver måned"],
  // A car's pane, as drawn
  sendingValue: ["{value} · sending", "{value} · sender"],
  sendingToCar: ["Sending to car…", "Sender til bilen…"],
  sendingToCarFor: ["Sending to car · {time}", "Sender til bilen · {time}"],
  waitThenAgain: ["Wait {n} s, then again", "Vent {n} s, og prøv igen"],
  failed: ["Failed", "Mislykkedes"],
  carCouldNot: ["The car could not do it", "Bilen kunne ikke gøre det"],
  carCouldNotWhy: ["The car could not do it ({why})", "Bilen kunne ikke gøre det ({why})"],
  carChargeHint: [
    "Normally the car and the charger start and stop charging by themselves. Use this only to control the car directly.",
    "Normalt starter og stopper bilen og laderen opladningen af sig selv. Brug kun dette til at styre bilen direkte.",
  ],
  settings: ["Settings", "Indstillinger"],
  colder: ["Colder", "Koldere"],
  warmer: ["Warmer", "Varmere"],
  carFromAbove: ["The car from above", "Bilen set ovenfra"],
  moreAboutCar: ["More about the car", "Mere om bilen"],
  theCar: ["The car", "Bilen"],
  chargeLimit: ["Charge limit", "Ladegrænse"],
  updated: ["Updated {ago}", "Opdateret {ago}"],
  outside: ["{deg}° outside", "{deg}° ude"],
  stopCharging: ["Stop charging", "Stop opladning"],
  startCharging: ["Start charging", "Start opladning"],
  overridesCar: ["Overrides the car", "Tilsidesætter bilen"],
  sinceTime: ["Since {time}", "Siden {time}"],
  software: ["Software {v}", "Software {v}"],
  // The charger's parts
  normal: ["Normal", "Normal"],
  force: ["Force", "Tving"],
  pause: ["Pause", "Pause"],
  chargerDown: ["The charger cannot be reached", "Laderen kan ikke nås"],
  forceOn: [
    "Charging now, whatever the charge mode says. Tap Normal to follow it again.",
    "Oplader nu, uanset hvad ladetilstanden siger. Tryk på Normal for at følge den igen.",
  ],
  forceOff: [
    "No charging until you tap Normal (or Force).",
    "Ingen opladning, før du trykker på Normal (eller Tving).",
  ],
  thisSession: ["This session", "Denne opladning"],
  sessionCost: ["Session cost", "Pris for opladningen"],
  started: ["Started", "Startet"],
  chargeMode: ["Charge mode", "Ladetilstand"],
  modeNow: ["Now", "Nu"],
  fullPower: ["Full power", "Fuld effekt"],
  readyBy: ["Ready by", "Klar til"],
  belowPrice: ["Below price", "Under pris"],
  auto: ["Auto", "Auto"],
  comingSoon: ["Coming soon", "Kommer snart"],
  modeNowHint: [
    "Charges at full power as soon as a car is connected.",
    "Oplader med fuld effekt, så snart en bil er tilsluttet.",
  ],
  readyAt2: ["Ready at", "Klar kl."],
  chargeTo: ["Charge to", "Oplad til"],
  change: ["Change", "Skift"],
  less: ["Less", "Mindre"],
  more: ["More", "Mere"],
  backToAutomatic: ["Back to automatic", "Tilbage til automatisk"],
  chargeBelow: ["Charge while the spot price is below", "Oplad, mens spotprisen er under"],
  comparedWith: [
    "Compared with the charger's own price, not the chart above",
    "Sammenlignet med laderens egen pris, ikke grafen ovenfor",
  ],
  override: ["override", "tilsidesat"],
  overrideUntil: ["override until {when}", "tilsidesat indtil {when}"],
  automatic: ["automatic", "automatisk"],
  carStopsAtLimit: ["the car stops at its limit", "bilen stopper ved sin grænse"],
  belowPriceOf: ["below {p} {unit}", "under {p} {unit}"],
  whenCheap: ["when cheap", "når det er billigt"],
  chargingCost: ["Charging cost", "Pris for opladning"],
  topUp: ["Top up below price after Ready by", "Fyld op under pris efter Klar til"],
  topUpHint: [
    "Charges on to the car's limit while the price is below the price limit",
    "Oplader videre til bilens grænse, mens prisen er under prisgrænsen",
  ],
  priceLimit: ["Price limit", "Prisgrænse"],
  priceLimitHint: [
    "For Below price, and the top-up after Ready by",
    "Til Under pris og til opfyldningen efter Klar til",
  ],
  chargeToDaily: ["Charge to every day", "Oplad til hver dag"],
  zeroCarLimit: ["0 = the car's limit", "0 = bilens grænse"],
  zeroCarLimitOf: ["0 = the car's limit ({p} %)", "0 = bilens grænse ({p} %)"],
  moreAboutCharger: ["More about the charger", "Mere om laderen"],
  // The prices
  electricityNow: ["Electricity now", "Elpris nu"],
  planFor: ["Plan for", "Planlæg for"],
  price: ["Price", "Pris"],
  forecast: ["Forecast", "Prognose"],
  cheapestWindow: ["Cheapest window", "Billigste periode"],
  dragChart: [
    "Drag across the chart to read a price",
    "Træk hen over grafen for at aflæse en pris",
  ],
  carN: ["Car {n}", "Bil {n}"],
  theCarLower: ["the car", "bilen"],
  cheapestFor: ["Cheapest for {what}", "Billigst for {what}"],
  beforeTime: ["before {time}", "før {time}"],
  forecastNote: ["(forecast)", "(prognose)"],
  average: ["{price} avg", "{price} i snit"],
  atItsLimit: ["{car} is at its limit", "{car} er ved sin grænse"],
  // Windows' defaults
  heatKept: ["heat kept", "varme bevaret"],
  remoteOff: [
    "Remote control is off on the machine. Turn it on there to start, pause or change it from here.",
    "Fjern\u00adstyring er slået fra på maskinen. Slå den til der for at starte, sætte på pause eller ændre den herfra.",
  ],
  level: ["Level", "Niveau"],
  manual: ["Manual", "Manuel"],
  openRoom: ["Open {room}", "Åbn {room}"],
  onBrightness: ["On · {p} %", "Til · {p} %"],
  // The heroes of windows
  heatThroughUnit: ["Heat through the unit", "Varme gennem enheden"],
  supplyIn: ["In", "Ind"],
  supplyReturn: ["Return", "Retur"],
  cooledBy: ["Cooling", "Afkøling"],
  waterBack: ["Water back", "Vand retur"],
  inUse: ["In use", "I brug"],
  circulating: ["Circulating", "Cirkulerer"],
  stopped: ["Stopped", "Stoppet"],
  pump: ["Pump", "Pumpe"],
  valve: ["Valve", "Ventil"],
  power: ["Power", "Effekt"],
  heatTarget: ["Target", "Ønsket"],
  powerThroughUnit: ["Power through the UPS", "Strøm gennem UPS'en"],
  batteryWouldLast: [
    "If the power goes now, the battery lasts",
    "Går strømmen nu, rækker batteriet",
  ],
  batteryLasts: ["The battery lasts", "Batteriet rækker"],
  shutdownAfter: ["Shutdown starts after about {n} min", "Nedlukning starter efter ca. {n} min"],
  shutdownIn: ["Shutdown starts in about {n} min", "Nedlukning starter om ca. {n} min"],
  shutdownStarts: ["Shutdown starts", "Nedlukning starter"],
  mains: ["Mains", "Elnettet"],
  noPower: ["No power", "Ingen strøm"],
  noPowerShort: ["No power", "Væk"],
  powerUse: ["Load", "Forbrug"],
  loadOf: ["{p}\u00a0% of {w}\u00a0W", "{p}\u00a0% af {w}\u00a0W"],
  voltage: ["Voltage", "Spænding"],
  waterToFloors: ["Water to the floors", "Vand til gulvene"],
  waterOut: ["Water out", "Vand ud"],
  runningLower: ["running", "kører"],
  stoppedLower: ["stopped", "stoppet"],
  waitingHeat: ["Waiting", "Venter"],
  roomsHeatingOf: ["Heating {n} of {of} rooms", "Varmer {n} af {of} rum"],
  noRoomsHeating: ["No rooms are heating", "Ingen rum varmer"],
  roomWaiting: ["1 room is waiting for heat", "1 rum venter på varme"],
  roomsWaiting: ["{n} rooms are waiting for heat", "{n} rum venter på varme"],
  batteryCharge: ["Battery: {p}", "Batteri: {p}"],
  historyFailed: ["The history could not be read", "Historikken kunne ikke læses"],
  roomsWarm: ["All rooms are warm enough", "Alle rum er varme nok"],
  timelineTitle: ["Heating {period}", "Varme {period}"],
  hoursHead: ["hours", "timer"],
  noneInPeriod: ["None in {period}", "Ingen i {period}"],
  waterThroughUnit: ["Water through the softener", "Vand gennem blødgørings\u00adanlægget"],
  hardnessIn: ["In from the waterworks", "Ind fra vandværket"],
  hardnessOut: ["Out to the house", "Ud til huset"],
  waterRuns: ["Water is running", "Vandet løber"],
  waterStill: ["No water used", "Ingen bruger vand"],
  waterNow: ["Flow now", "Forbrug nu"],
  litresAnHour: ["L/h", "L/time"],
  columnN: ["Column {n}", "Søjle {n}"],
  litresLeft: ["left", "tilbage"],
  regenerated: ["Regenerated", "Regenereret"],
  regenerating: ["Regenerating", "Regenererer"],
  salt: ["Salt", "Salt"],
  saltLasts: ["lasts about", "rækker ca."],
  daysOf: ["{n} days", "{n} dage"],
  saltUsedUp: ["used up", "opbrugt"],
  perDay: ["Per day", "Pr. dag"],
  todayTitle: ["Today", "I dag"],
  todayAt: ["today {time}", "i dag {time}"],
  tomorrowAt: ["tomorrow {time}", "i morgen {time}"],
  yesterdayAt: ["yesterday {time}", "i går {time}"],
  airThroughUnit: ["Air through the unit", "Luft gennem enheden"],
  theUnit: ["the unit", "enheden"],
  ventOutside: ["Outside", "Udeluft"],
  toRooms: ["To the rooms", "Til rummene"],
  fromRooms: ["From the rooms", "Fra rummene"],
  ventOut: ["Out", "Afkast"],
  holdToStop: ["Hold to stop", "Hold inde for at stoppe"],
  pausedLower: ["paused", "på pause"],
  left: ["left", "tilbage"],
  readyAtTime: ["Ready at {time}", "Klar kl. {time}"],
  finishedAt: ["Finished at {time}", "Færdig kl. {time}"],
  lastRunFinished: ["Last run finished {ago}", "Sidste kørsel sluttede {ago}"],
  continue: ["Continue", "Fortsæt"],
  start: ["Start", "Start"],
  occupied: ["Occupied", "Optaget"],
  clear: ["Clear", "Fri"],
  occupiedFor: ["For {time}", "I {time}"],
  clearFor: ["Clear for {time}", "Fri i {time}"],
  sensorDown: ["The sensor doesn't answer", "Sensoren svarer ikke"],
  seesSomeone: ["Sees someone", "Ser nogen"],
  seen: ["Seen {ago}", "Set {ago}"],
  idle: ["Idle", "Inaktiv"],
  cooling: ["Cooling", "Køling"],
  dewPoint: ["dew point {deg}°", "dugpunkt {deg}°"],
  lower: ["Lower", "Lavere"],
  higher: ["Higher", "Højere"],
  roomsHeating: ["{n} of {of} rooms heating now", "{n} af {of} rum varmer nu"],
  roomsCooling: ["{n} of {of} rooms cooling now", "{n} af {of} rum køler nu"],
  // The editor
  configFile: ["Configuration file", "Konfigurationsfil"],
  configFileHelp: [
    "The card's YAML file, such as /local/house3d/house.yaml",
    "Kortets YAML-fil, f.eks. /local/house3d/house.yaml",
  ],
  // A history
  loading: ["Loading…", "Indlæser…"],
  noHistoryYet: ["No history yet", "Ingen historik endnu"],
  theLastHour: ["the last hour", "den seneste time"],
  theLastHours: ["the last {n} hours", "de seneste {n} timer"],
  theLastDays: ["the last {n} days", "de seneste {n} dage"],
  shadeTimes: [
    { one: "{label} once in {period}", other: "{label} {n} times in {period}" },
    { one: "{label} én gang i {period}", other: "{label} {n} gange i {period}" },
  ],
  notInPeriod: ["Not {label} in {period}", "Ikke {label} i {period}"],
  andMore: ["and {n} more", "og {n} mere"],
  gettingHistory: ["Getting the history…", "Henter historikken…"],
  // The Music link
  music: ["Music", "Musik"],
  musicLower: ["music", "musik"],
  nPlaying: ["{n} playing", "{n} spiller"],
  nothingPlaying: ["Nothing playing", "Intet afspilles"],
  nothingPlayingLower: ["nothing playing", "intet afspilles"],
  musicLink: ["Music, {state}. Opens the Music page", "Musik, {state}. Åbner musiksiden"],
  musicLinkWho: [
    "Music, {state}: {who}. Opens the Music page",
    "Musik, {state}: {who}. Åbner musiksiden",
  ],
  backToHouse: ["Back to the house", "Tilbage til huset"],
  stopAllMusic: ["Stop all music", "Stop al musik"],
  nowPlaying: ["Now playing", "Afspiller nu"],
  playMusic: ["Play music", "Afspil musik"],
  reconnecting: [
    "Reconnecting to Home Assistant… The buttons work again as soon as it is back.",
    "Gen\u00adopretter forbindelsen til Home Assistant… Knapperne virker igen, så snart den er tilbage.",
  ],
  cancel: ["Cancel", "Annuller"],
  tryAgain: ["Try again", "Prøv igen"],
  pausedRooms: [
    { one: "Paused {n} room", other: "Paused {n} rooms" },
    { one: "Satte {n} rum på pause", other: "Satte {n} rum på pause" },
  ],
  stoppedNames: ["Stopped {names}", "Stoppede {names}"],
  pausedName: ["Paused {name}", "Satte {name} på pause"],
  resumeRooms: [
    { one: "Resume {n} room", other: "Resume {n} rooms" },
    { one: "Genoptag {n} rum", other: "Genoptag {n} rum" },
  ],
  sonosHoldsSpotify: [
    "Sonos still holds the Spotify session: end it in the Spotify app that started it.",
    "Sonos holder stadig Spotify-sessionen: afslut den i den Spotify-app, der startede den.",
  ],
  sonosHoldsSpotifyOf: [
    "Sonos still holds the Spotify session: end it in {who} Spotify app.",
    "Sonos holder stadig Spotify-sessionen: afslut den i {who} Spotify-app.",
  ],
  sonosHoldsRadio: ["Sonos still holds the radio station.", "Sonos holder stadig radiostationen."],
  stillReady: ["{name} still has {what} ready.", "{name} har stadig {what} klar."],
  didNotStart: ["{name} didn't start. Try again.", "{name} startede ikke. Prøv igen."],
  didNotPause: ["{name} didn't pause. Try again.", "{name} blev ikke sat på pause. Prøv igen."],
  didNotTurnOff: ["{name} didn't turn off. Try again.", "{name} slukkede ikke. Prøv igen."],
  turningOff: ["Turning off {name}…", "Slukker {name}…"],
  // Now playing
  startingIn: ["Starting {where}…", "Starter {where}…"],
  previousSong: ["Previous song", "Forrige sang"],
  nextSong: ["Next song", "Næste sang"],
  muteName: ["Mute {name}", "Slå lyden fra i {name}"],
  openNowPlaying: ["Open Now playing", "Åbn Afspiller nu"],
  closeNowPlaying: ["Close Now playing", "Luk Afspiller nu"],
  openNowPlayingOf: ["Open Now playing: {name}", "Åbn Afspiller nu: {name}"],
  closeNowPlayingOf: ["Close Now playing: {name}", "Luk Afspiller nu: {name}"],
  repeatAll: ["Repeat: all", "Gentag: alle"],
  repeatOne: ["Repeat: one song", "Gentag: én sang"],
  repeatOff: ["Repeat: off", "Gentag: fra"],
  shuffle: ["Shuffle", "Bland"],
  positionInSong: ["Position in the song", "Position i sangen"],
  timeOf: ["{time} of {of}", "{time} af {of}"],
  liveRadio: ["Live radio", "Direkte radio"],
  playSomethingElse: ["Play something else", "Afspil noget andet"],
  stopsAt: ["Stops {time}", "Stopper {time}"],
  sleepTimer: ["Sleep timer", "Sleep-timer"],
  sleepTimerStops: [
    "Sleep timer: music stops at {time}",
    "Sleep-timer: musikken stopper kl. {time}",
  ],
  clearQueue: ["Clear", "Ryd"],
  clearName: ["Clear {name}", "Ryd {name}"],
  queue: ["Queue", "Kø"],
  speakers: ["Speakers", "Højttalere"],
  play: ["Play", "Afspil"],
  turnOff: ["Turn off", "Sluk"],
  turnOffName: ["Turn off {name}", "Sluk {name}"],
  musicStopsAt: ["Music stops at {time}", "Musikken stopper kl. {time}"],
  noSleepTimer: ["No sleep timer", "Ingen sleep-timer"],
  whoseAccount: ["{who} account", "{who} konto"],
  whoseSpotify: ["{who} Spotify", "{who} Spotify"],
  throughMa: ["Through Music Assistant", "Gennem Music Assistant"],
  checkingWho: ["Checking who is playing…", "Tjekker, hvem der spiller…"],
  checking: ["Checking", "Tjekker"],
  spotifySlow: ["Spotify can take up to 30 s to tell", "Spotify kan være op til 30 s om at svare"],
  unknownWho: ["Unknown", "Ukendt"],
  radioNotLinked: ["Radio isn't linked to anyone", "Radio er ikke knyttet til nogen"],
  spotifyNotLinked: ["Spotify not linked", "Spotify er ikke knyttet"],
  startedInMa: ["Started in Music Assistant", "Startet i Music Assistant"],
  notLinked: ["Not linked to anyone", "Ikke knyttet til nogen"],
  starting: ["Starting", "Starter"],
  startingDots: ["Starting…", "Starter…"],
  pauseName: ["Pause {name}", "Sæt {name} på pause"],
  playName: ["Play {name}", "Afspil {name}"],
  playingIn: ["Playing in {where}", "Spiller i {where}"],
  backToNowPlaying: ["Back to Now playing", "Tilbage til Afspiller nu"],
  nSongs: [
    { one: "{n} songs", other: "{n} songs" },
    { one: "{n} sang", other: "{n} sange" },
  ],
  gettingQueue: ["Getting the queue…", "Henter køen…"],
  noQueue: ["Couldn't get the queue.", "Kunne ikke hente køen."],
  song: ["Song", "Sang"],
  nowPlayingLower: ["now playing", "spiller nu"],
  takeOutOfQueue: ["Take {title} out of the queue", "Tag {title} ud af køen"],
  showMore: ["Show more", "Vis mere"],
  stopName: ["Stop {name}", "Stop {name}"],
  startingLower: ["starting {where}", "starter {where}"],
  startingAlone: ["starting", "starter"],
  notPlayingLower: ["not playing", "afspiller ikke"],
  // Speakers
  volumeOf: ["Volume, {name}", "Lyd\u00adstyrke, {name}"],
  groupVolumeDown: ["Group volume down", "Gruppens lyd\u00adstyrke ned"],
  groupVolumeUp: ["Group volume up", "Gruppens lyd\u00adstyrke op"],
  nameVolumeDown: ["{name} volume down", "{name} lyd\u00adstyrke ned"],
  nameVolumeUp: ["{name} volume up", "{name} lyd\u00adstyrke op"],
  muted: ["Muted", "Lyd fra"],
  groupVolume: ["Group volume", "Gruppens lyd\u00adstyrke"],
  moreFor: ["More for {name}", "Mere for {name}"],
  takeOutOfGroup: ["Take {name} out of the group", "Tag {name} ud af gruppen"],
  whoIsPlaying: ["{who} is playing", "{who} spiller"],
  playingLower: ["playing", "spiller"],
  addToGroup: ["Add {name} to the group", "Føj {name} til gruppen"],
  busyThere: ["{busy} there", "{busy} der"],
  addSpeaker: ["Add a speaker:", "Tilføj en højttaler:"],
  joins: ["{name} joins {group}.", "{name} kommer med i {group}."],
  takeName: ["Take {name}", "Overtag {name}"],
  didNotJoin: ["{name} didn't join. Try again.", "{name} kom ikke med. Prøv igen."],
  leftGroup: ["{name} stopped and left the group", "{name} stoppede og forlod gruppen"],
  undo: ["Undo", "Fortryd"],
  takeOut: ["Take out of the group", "Tag ud af gruppen"],
  takeOutText: [
    "Its music stops. You can undo it right after.",
    "Musikken der stopper. Du kan fortryde det lige efter.",
  ],
  // Spotify
  spPlaylist: ["Playlist", "Playliste"],
  spAlbum: ["Album", "Album"],
  spTrack: ["Track", "Nummer"],
  spArtist: ["Artist", "Kunstner"],
  continueOnStereo: ["Continue on the stereo", "Fortsæt på anlægget"],
  whatPlayedLast: ["What {name} played last", "Det, {name} spillede sidst"],
  spotifyOf: ["{name} Spotify", "{name} Spotify"],
  gettingName: ["Getting {name}…", "Henter {name}…"],
  couldNotGet: ["Couldn't get {name} from Spotify.", "Kunne ikke hente {name} fra Spotify."],
  couldNotGetWhy: [
    "Couldn't get {name} from Spotify: {why}",
    "Kunne ikke hente {name} fra Spotify: {why}",
  ],
  nothingHere: ["Nothing here.", "Intet her."],
  playNext: ["Play next", "Afspil som næste"],
  addToQueue: ["Add to queue", "Føj til kø"],
  showSongs: ["Show songs", "Vis sange"],
  inName: ["in {name}", "i {name}"],
  playsIn: ["Plays in {name}", "Spiller i {name}"],
  takeThem: ["Take them", "Overtag dem"],
  startingWhatIn: ["Starting {what} in {where}…", "Starter {what} i {where}…"],
  nameDidNotStart: ["{name} didn't start. Try again.", "{name} startede ikke. Prøv igen."],
  noMaPlayer: [
    "{where} has no Music Assistant player, so {who} can't play there.",
    "{where} har ingen Music Assistant-afspiller, så {who} kan ikke spille der.",
  ],
  maCouldNotPlay: [
    "Music Assistant couldn't play {name}.",
    "Music Assistant kunne ikke afspille {name}.",
  ],
  playThroughSonos: ["Play through Sonos", "Afspil gennem Sonos"],
  adding: ["Adding…", "Tilføjer…"],
  playsNextIn: ["{name} plays next in {where}", "{name} spiller som næste i {where}"],
  addedToQueueIn: ["Added {name} to the queue in {where}", "Føjede {name} til køen i {where}"],
  takeStereoFromTv: ["Take the stereo from the TV?", "Tag anlægget fra tv'et?"],
  takeStereoFromTvText: [
    "The TV is using the stereo. Its sound stops while music plays.",
    "Tv'et bruger anlægget. Dets lyd stopper, mens der spilles musik.",
  ],
  // Play music
  spotifyStereoOnly: ["Spotify · stereo only", "Spotify · kun anlægget"],
  tvUsesIt: ["TV is using it", "Tv'et bruger det"],
  playsInHeading: ["Plays in", "Spiller i"],
  googleSpeakers: ["Google speakers", "Google-højttalere"],
  sonosSpeakers: ["Sonos speakers", "Sonos-højttalere"],
  spotifyCannotSee: [
    "{who} can't see {name} right now. Choose it once in the Spotify app on a phone; then it can be started from here.",
    "{who} kan ikke se {name} lige nu. Vælg det én gang i Spotify-appen på en telefon; så kan det startes herfra.",
  ],
  stereoNeedsSpotify: [
    "Music on {name} plays through someone's Spotify. Choose a person below.",
    "Musik på {name} spiller gennem nogens Spotify. Vælg en person nedenfor.",
  ],
  playThrough: ["Play through", "Afspil gennem"],
  maNotAnswering: [
    "Music Assistant isn't answering. Spotify plays through Sonos meanwhile.",
    "Music Assistant svarer ikke. Spotify spiller gennem Sonos imens.",
  ],
  googleNeedsSpotify: [
    "Music on the Google speakers comes from Spotify. Choose a person with Spotify below.",
    "Musik på Google-højttalerne kommer fra Spotify. Vælg en person med Spotify nedenfor.",
  ],
  pickGoogleSpeaker: ["Pick a Google speaker", "Vælg en Google-højttaler"],
  pickSpeakers: ["Pick one or more speakers.", "Vælg en eller flere højttalere."],
  pickSpeakersShort: ["Pick speakers", "Vælg højttalere"],
  shared: ["Shared", "Fælles"],
  whatToPlay: ["What to play", "Hvad der skal spilles"],
  sonosFavorites: ["Sonos favorites", "Sonos-favoritter"],
  sonosOnly: ["Sonos only", "kun Sonos"],
  radio: ["Radio", "Radio"],
  noSharedFavorites: ["No shared favorites.", "Ingen fælles favoritter."],
  noSonosFavorites: ["No Sonos favorites for {name}.", "Ingen Sonos-favoritter for {name}."],
  nameYou: ["{name} (you)", "{name} (dig)"],
  musicFrom: ["Music from", "Musik fra"],
  startingStereo: ["Starting the stereo…", "Starter anlægget…"],
  stereoDidNotStart: ["The stereo didn't start", "Anlægget startede ikke"],
  checkPower: ["Check that it has power.", "Tjek, at det har strøm."],
  stereoIsOff: [
    "The stereo is off. It turns on when you play.",
    "Anlægget er slukket. Det tænder, når du spiller.",
  ],
  sound: ["Sound", "Lyd"],
  allOtherValues: ["All other values ({n})", "Alle andre værdier ({n})"],
} satisfies Record<string, readonly [english: Text, danish: Text]>;

/** The keys of the card's texts. */
export type TextKey = keyof typeof TEXTS;

/** A language the card speaks. */
export type Language = "en" | "da";

/** Returns the card's language for a Home Assistant language: Danish for `da*`, else English. */
export function cardLanguage(language: string | undefined): Language {
  return language?.toLowerCase().startsWith("da") ? "da" : "en";
}

let current: Language = "en";
let spoken = "en";

/**
 * Speaks the language Home Assistant's frontend uses, English without one.
 *
 * @returns Whether Home Assistant's language changed.
 */
export function useLanguage(
  hass:
    { readonly language?: string; readonly locale?: { readonly language?: string } } | undefined,
): boolean {
  const next = hass?.language ?? hass?.locale?.language ?? "en";
  const changed = next !== spoken;
  spoken = next;
  current = cardLanguage(next);
  return changed;
}

/** The language the card speaks. */
export function language(): Language {
  return current;
}

/** Home Assistant's language code, as its frontend gives it: `da`, `en`, `pt-BR`. */
export function haLanguage(): string {
  return spoken;
}

const plurals: Readonly<Record<Language, Intl.PluralRules>> = {
  en: new Intl.PluralRules("en"),
  da: new Intl.PluralRules("da"),
};

/** A text in the card's language, with its `{name}` placeholders filled in. */
export function t(key: TextKey, values: Readonly<Record<string, string | number>> = {}): string {
  const text: Text = TEXTS[key][current === "da" ? 1 : 0];
  const template =
    typeof text === "string"
      ? text
      : plurals[current].select(Number(values.n ?? 0)) === "one"
        ? text.one
        : text.other;
  return unmarked(template).replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

/**
 * A text written in the YAML: one text, or one text per language, keyed by Home Assistant's
 * language codes such as `en`, `da` or `pt-BR`.
 */
export type Phrase = string | Readonly<Record<string, string>>;

/** Whether a key is written as a language code: `da`, `en`, `pt-BR`, `zh-Hans`. */
export function isLanguageCode(key: string): boolean {
  return /^[a-z]{2,3}(-[a-z0-9]+)*$/i.test(key);
}

/**
 * A value of the YAML as a phrase: a text, a number as its text, or a map of them by language
 * codes; anything else, an empty map and a map holding anything else, is none.
 */
export function readPhrase(value: unknown): Phrase | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const entries = Object.entries(value);
  const texts = entries.flatMap(([k, v]: [string, unknown]): [string, string][] =>
    isLanguageCode(k) && (typeof v === "string" || typeof v === "number") ? [[k, String(v)]] : [],
  );
  return texts.length && texts.length === entries.length ? Object.fromEntries(texts) : undefined;
}

/** Whether a value is written as a phrase, or not written at all. */
export function isPhrase(value: unknown): boolean {
  return value === null || value === undefined || readPhrase(value) !== undefined;
}

/**
 * A phrase in a language: its text for that language, else for the language's main part (`pt`
 * for `pt-BR`), else the English one, else the first one written.
 *
 * @param lang - Home Assistant's language code; without one, the language Home Assistant shows.
 */
export function say(phrase: Phrase, lang: string = spoken): string {
  if (typeof phrase === "string") return phrase;
  const entries = Object.entries(phrase);
  const find = (code: string): string | undefined =>
    entries.find(([k]) => k.toLowerCase() === code.toLowerCase())?.[1];
  const main = lang.replace(/-.*/, "");
  return find(lang) ?? find(main) ?? find("en") ?? entries[0]?.[1] ?? "";
}

/** Every text, by its key, in both languages; for the tests. */
export function allTexts(): Readonly<Record<string, readonly [Text, Text]>> {
  return TEXTS;
}
