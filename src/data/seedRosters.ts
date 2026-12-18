// APPROXIMATE seed data for the 2026 season: real player names with estimated
// ages and overall ratings, written from general knowledge, not an official
// source. Rosters change constantly; replace them with a CSV import in Settings
// (Phase 2). Remaining roster spots are filled with generated players.
//
// Format per line: POS,Name,Age,OVR[,Dev] where Dev is S (Star), SS (Superstar) or X (X-Factor).

export const SEED_ROSTERS: Record<string, string> = {
  BUF: `QB,Josh Allen,30,96,X
HB,James Cook,27,88,S
WR,Khalil Shakir,26,82
WR,Keon Coleman,23,76
WR,Joshua Palmer,27,75
TE,Dalton Kincaid,27,81
TE,Dawson Knox,30,75
LT,Dion Dawkins,32,86
LG,David Edwards,28,78
C,Connor McGovern,29,80
RT,Spencer Brown,28,80
DT,Ed Oliver,28,85,S
RE,Joey Bosa,31,81
LE,Greg Rousseau,26,83
MLB,Terrel Bernard,27,82
ROLB,Matt Milano,32,77
CB,Christian Benford,25,84
CB,Maxwell Hairston,23,75
SS,Taylor Rapp,28,76
K,Tyler Bass,29,80`,
  MIA: `QB,Tua Tagovailoa,28,79
HB,De'Von Achane,25,89,SS
WR,Jaylen Waddle,28,86
WR,Malik Washington,25,74
TE,Darren Waller,34,74
LT,Patrick Paul,25,74
C,Aaron Brewer,29,80
RT,Austin Jackson,27,76
DT,Zach Sieler,31,85
DT,Kenneth Grant,23,74
LE,Chop Robinson,24,78
RE,Bradley Chubb,30,79
MLB,Jordyn Brooks,29,83
CB,Kader Kohou,27,74
SS,Minkah Fitzpatrick,30,82
K,Jason Sanders,31,82`,
  NE: `QB,Drake Maye,24,88,SS
HB,TreVeyon Henderson,24,80,S
HB,Rhamondre Stevenson,28,77
WR,Stefon Diggs,32,82
WR,Kayshon Boutte,24,76
TE,Hunter Henry,31,80
LT,Will Campbell,22,78,S
C,Garrett Bradbury,31,75
RT,Morgan Moses,35,77
DT,Milton Williams,27,85
DT,Christian Barmore,27,82
RE,Harold Landry,30,80
MLB,Robert Spillane,30,81
CB,Christian Gonzalez,24,90,SS
CB,Carlton Davis,30,80
SS,Kyle Dugger,30,77
K,Andres Borregales,23,76`,
  NYJ: `QB,Justin Fields,27,74
HB,Breece Hall,25,85
WR,Garrett Wilson,26,88,S
WR,Josh Reynolds,31,73
TE,Mason Taylor,22,74
LT,Olu Fashanu,24,80
C,Joe Tippmann,25,80
RT,Armand Membou,22,77,S
DT,Jowon Briggs,24,72
LE,Jermaine Johnson,27,80
RE,Will McDonald,27,79
MLB,Jamien Sherwood,26,80
LOLB,Quincy Williams,29,80
CB,Brandon Stephens,29,77
FS,Andre Cisco,26,78`,
  BAL: `QB,Lamar Jackson,29,94,X
HB,Derrick Henry,32,90,S
WR,Zay Flowers,26,86
WR,Rashod Bateman,26,79
TE,Mark Andrews,31,83
TE,Isaiah Likely,26,79
LT,Ronnie Stanley,32,82
C,Tyler Linderbaum,26,89,S
RT,Roger Rosengarten,24,78
DT,Nnamdi Madubuike,28,88
DT,Travis Jones,27,79
RE,Kyle Van Noy,35,77
MLB,Roquan Smith,29,92,S
CB,Marlon Humphrey,30,84
CB,Nate Wiggins,23,79
SS,Kyle Hamilton,25,96,X
FS,Malaki Starks,22,77
K,Tyler Loop,25,77`,
  CIN: `QB,Joe Burrow,29,93,X
HB,Chase Brown,26,83
WR,Ja'Marr Chase,26,97,X
WR,Tee Higgins,27,88
TE,Mike Gesicki,31,74
LT,Orlando Brown Jr.,30,79
RT,Amarius Mims,24,78
DT,B.J. Hill,31,78
RE,Trey Hendrickson,31,88
LE,Shemar Stewart,23,73
MLB,Logan Wilson,30,79
CB,DJ Turner,25,79
CB,Cam Taylor-Britt,27,76
SS,Jordan Battle,26,74
K,Evan McPherson,27,82`,
  CLE: `QB,Shedeur Sanders,24,71
HB,Quinshon Judkins,23,79
WR,Jerry Jeudy,27,80
WR,Cedric Tillman,26,73
TE,David Njoku,30,79
TE,Harold Fannin Jr.,22,76
LG,Joel Bitonio,35,83
RG,Wyatt Teller,31,80
RT,Jack Conklin,32,77
DT,Mason Graham,22,82,S
RE,Myles Garrett,30,98,X
LE,Alex Wright,27,74
MLB,Carson Schwesinger,23,78
CB,Denzel Ward,29,88
CB,Martin Emerson Jr.,26,77
SS,Grant Delpit,28,80
K,Andre Szmyt,26,75`,
  PIT: `QB,Aaron Rodgers,42,74
HB,Jaylen Warren,27,80
WR,DK Metcalf,28,87
WR,Calvin Austin III,27,73
TE,Pat Freiermuth,28,79
LT,Broderick Jones,25,76
C,Zach Frazier,24,82
RG,Mason McCormick,25,76
RT,Troy Fautanu,24,77
DT,Cameron Heyward,37,85
DT,Derrick Harmon,23,74
ROLB,T.J. Watt,32,92,SS
LOLB,Alex Highsmith,29,80
MLB,Patrick Queen,27,81
CB,Joey Porter Jr.,25,82
CB,Jalen Ramsey,32,84
FS,DeShon Elliott,29,77
K,Chris Boswell,35,86`,
  HOU: `QB,C.J. Stroud,25,85,S
HB,Joe Mixon,30,81
WR,Nico Collins,27,91,S
WR,Christian Kirk,30,78
WR,Jayden Higgins,23,75
TE,Dalton Schultz,30,77
LT,Aireontae Ersery,23,73
C,Jake Andrews,27,72
DT,Sheldon Rankins,32,76
RE,Will Anderson Jr.,25,93,X
LE,Danielle Hunter,32,90,S
MLB,Azeez Al-Shaair,29,82
CB,Derek Stingley Jr.,25,94,SS
CB,Kamari Lassiter,24,82
SS,Calen Bullock,24,80
FS,Jalen Pitre,27,79
K,Ka'imi Fairbairn,32,82`,
  IND: `QB,Daniel Jones,29,79
HB,Jonathan Taylor,27,93,SS
WR,Michael Pittman Jr.,29,80
WR,Josh Downs,25,80
WR,Alec Pierce,26,79
TE,Tyler Warren,24,80,S
LT,Bernhard Raimann,28,82
LG,Quenton Nelson,30,92,S
RT,Braden Smith,30,78
DT,DeForest Buckner,32,87
LE,Laiatu Latu,25,78
RE,Kwity Paye,27,78
MLB,Zaire Franklin,30,80
CB,Sauce Gardner,26,90,SS
CB,Charvarius Ward,30,79
FS,Camryn Bynum,28,79
K,Spencer Shrader,25,74`,
  JAX: `QB,Trevor Lawrence,27,82
HB,Travis Etienne,27,79
WR,Brian Thomas Jr.,24,86,S
WR,Travis Hunter,23,79,S
WR,Jakobi Meyers,30,79
TE,Brenton Strange,25,75
LT,Walker Little,27,74
C,Robert Hainsey,27,74
RT,Anton Harrison,24,78
DT,DaVon Hamilton,29,77
LE,Travon Walker,26,81
RE,Josh Hines-Allen,28,89,S
MLB,Foyesade Oluokun,31,80
CB,Tyson Campbell,26,80
CB,Jourdan Lewis,30,78
FS,Eric Murray,32,74
K,Cam Little,23,80`,
  TEN: `QB,Cam Ward,24,76,S
HB,Tony Pollard,29,80
WR,Calvin Ridley,31,79
WR,Elic Ayomanor,23,72
TE,Chig Okonkwo,27,74
LT,Dan Moore Jr.,27,74
C,Lloyd Cushenberry,29,78
RT,JC Latham,23,75
DT,Jeffery Simmons,29,92,S
DT,T'Vondre Sweat,25,77
RE,Arden Key,30,74
MLB,Cody Barton,30,74
CB,L'Jarius Sneed,29,80
CB,Jarvis Brownlee Jr.,24,74
SS,Amani Hooker,28,78
K,Joey Slye,30,78`,
  DEN: `QB,Bo Nix,26,84,S
HB,J.K. Dobbins,28,79
HB,RJ Harvey,25,76
WR,Courtland Sutton,31,84
WR,Troy Franklin,24,74
TE,Evan Engram,32,78
LT,Garett Bolles,34,84
LG,Ben Powers,30,83
C,Luke Wattenberg,29,78
RG,Quinn Meinerz,28,90,S
RT,Mike McGlinchey,32,82
DT,Zach Allen,29,88
LE,Nik Bonitto,27,88,S
DT,D.J. Jones,31,79
MLB,Alex Singleton,33,78
CB,Patrick Surtain II,26,96,X
CB,Riley Moss,26,79
SS,Talanoa Hufanga,27,80
K,Wil Lutz,32,82`,
  KC: `QB,Patrick Mahomes,31,93,X
HB,Isiah Pacheco,27,77
WR,Rashee Rice,26,85
WR,Xavier Worthy,23,80
TE,Travis Kelce,37,82
LT,Josh Simmons,22,76
LG,Trey Smith,27,90,S
C,Creed Humphrey,27,95,SS
RT,Jawaan Taylor,29,76
DT,Chris Jones,32,93,SS
RE,George Karlaftis,25,84
LE,Mike Danna,29,75
MLB,Nick Bolton,26,82
CB,Trent McDuffie,26,90,S
CB,Jaylen Watson,28,76
SS,Bryan Cook,27,78
K,Harrison Butker,31,85`,
  LV: `QB,Geno Smith,36,78
HB,Ashton Jeanty,22,86,SS
WR,Tre Tucker,25,74
TE,Brock Bowers,24,92,X
LT,Kolton Miller,31,86
C,Jackson Powers-Johnson,23,79
DT,Adam Butler,32,75
RE,Maxx Crosby,29,95,X
LE,Malcolm Koonce,28,75
MLB,Germaine Pratt,30,77
CB,Eric Stokes,27,74
FS,Jeremy Chinn,28,79
K,Daniel Carlson,31,82`,
  LAC: `QB,Justin Herbert,28,90,S
HB,Omarion Hampton,23,82,S
WR,Ladd McConkey,25,87,S
WR,Quentin Johnston,25,77
WR,Keenan Allen,34,78
TE,Oronde Gadsden II,23,74
LT,Rashawn Slater,27,90
RT,Joe Alt,23,88,S
C,Bradley Bozeman,32,75
DT,Teair Tart,30,76
RE,Khalil Mack,35,85
LE,Tuli Tuipulotu,24,82
MLB,Daiyan Henley,26,82
CB,Tarheeb Still,24,78
SS,Derwin James Jr.,30,91,S
FS,Elijah Molden,27,74
K,Cameron Dicker,26,88`,
  DAL: `QB,Dak Prescott,33,86
HB,Javonte Williams,26,80
WR,CeeDee Lamb,27,93,S
WR,George Pickens,25,86
TE,Jake Ferguson,27,80
LT,Tyler Guyton,25,76
LG,Tyler Smith,25,90,S
C,Cooper Beebe,25,79
RG,Tyler Booker,22,76
RT,Terence Steele,29,79
DT,Quinnen Williams,28,92,S
DT,Osa Odighizuwa,28,82
RE,Donovan Ezeiruaku,23,73
MLB,DeMarvion Overshown,26,80
CB,DaRon Bland,27,81
CB,Trevon Diggs,28,80
SS,Malik Hooker,30,78
K,Brandon Aubrey,31,94,S`,
  NYG: `QB,Jaxson Dart,23,76,S
QB,Russell Wilson,37,72
HB,Cam Skattebo,24,79
WR,Malik Nabers,23,90,SS
WR,Wan'Dale Robinson,25,77
TE,Theo Johnson,25,74
LT,Andrew Thomas,31,86
C,John Michael Schmitz,27,76
RT,Jermaine Eluemunor,32,76
DT,Dexter Lawrence,29,93,S
LE,Brian Burns,28,88
RE,Abdul Carter,22,84,SS
ROLB,Kayvon Thibodeaux,25,79
MLB,Bobby Okereke,30,79
CB,Paulson Adebo,27,79
CB,Deonte Banks,25,74
SS,Jevon Holland,26,81
K,Graham Gano,39,74`,
  PHI: `QB,Jalen Hurts,28,87,S
HB,Saquon Barkley,29,93,X
WR,A.J. Brown,29,91,S
WR,DeVonta Smith,28,87
TE,Dallas Goedert,31,80
LT,Jordan Mailata,29,92,S
LG,Landon Dickerson,28,89
C,Cam Jurgens,27,84
RG,Tyler Steen,26,77
RT,Lane Johnson,36,90
DT,Jalen Carter,25,92,SS
DT,Jordan Davis,26,84
RE,Jaelan Phillips,27,82
LE,Nolan Smith,25,80
LOLB,Zack Baun,29,88
MLB,Jihaad Campbell,22,76
CB,Quinyon Mitchell,24,88,S
CB,Cooper DeJean,23,86,S
SS,Reed Blankenship,27,80
K,Jake Elliott,31,80`,
  WAS: `QB,Jayden Daniels,25,89,X
HB,Jacory Croskey-Merritt,25,76
WR,Terry McLaurin,31,87
WR,Deebo Samuel,30,80
TE,Zach Ertz,35,76
LT,Laremy Tunsil,32,88
LG,Brandon Coleman,25,75
C,Tyler Biadasz,29,77
RT,Josh Conerly Jr.,22,73
DT,Daron Payne,29,83
DT,Javon Kinlaw,28,78
LE,Dorance Armstrong,29,76
MLB,Frankie Luvu,30,84
MLB,Bobby Wagner,36,80
CB,Marshon Lattimore,30,78
CB,Mike Sainristil,25,79
SS,Quan Martin,26,75
K,Matt Gay,32,76`,
  CHI: `QB,Caleb Williams,24,84,S
HB,D'Andre Swift,27,79
WR,Rome Odunze,24,83,S
WR,DJ Moore,29,82
WR,Luther Burden III,22,76
TE,Colston Loveland,22,79,S
TE,Cole Kmet,27,75
LT,Ozzy Trapilo,23,73
LG,Joe Thuney,34,88
C,Drew Dalman,28,82
RG,Jonah Jackson,30,77
RT,Darnell Wright,25,82
DT,Grady Jarrett,33,80
RE,Montez Sweat,30,84
LE,Dayo Odeyingbo,27,76
MLB,T.J. Edwards,30,82
CB,Jaylon Johnson,27,86
CB,Tyrique Stevenson,26,77
FS,Kevin Byard,33,82
K,Cairo Santos,34,80`,
  DET: `QB,Jared Goff,32,87
HB,Jahmyr Gibbs,24,94,X
HB,David Montgomery,29,81
WR,Amon-Ra St. Brown,27,95,SS
WR,Jameson Williams,25,84
TE,Sam LaPorta,25,82
LT,Taylor Decker,33,81
RT,Penei Sewell,26,97,X
LG,Christian Mahogany,25,76
DT,Alim McNeill,26,80
DT,Tyleik Williams,23,74
RE,Aidan Hutchinson,26,94,X
MLB,Jack Campbell,26,88,S
ROLB,Derrick Barnes,27,78
CB,Terrion Arnold,24,80
CB,D.J. Reed,30,82
SS,Brian Branch,25,87
FS,Kerby Joseph,26,89
K,Jake Bates,27,82`,
  GB: `QB,Jordan Love,28,84
HB,Josh Jacobs,28,88
WR,Jayden Reed,26,79
WR,Matthew Golden,22,77
WR,Romeo Doubs,26,76
TE,Tucker Kraft,26,85,S
LT,Rasheed Walker,26,77
LG,Aaron Banks,29,78
C,Elgton Jenkins,31,82
RT,Zach Tom,27,87
DT,Kenny Clark,31,82
RE,Micah Parsons,27,97,X
LE,Rashan Gary,28,84
MLB,Quay Walker,26,80
LOLB,Edgerrin Cooper,24,84,S
CB,Keisean Nixon,29,78
CB,Carrington Valentine,25,74
FS,Xavier McKinney,27,90,S
K,Brandon McManus,35,78`,
  MIN: `QB,J.J. McCarthy,23,74,S
HB,Aaron Jones,31,79
WR,Justin Jefferson,27,97,X
WR,Jordan Addison,24,83
TE,T.J. Hockenson,29,82
LT,Christian Darrisaw,27,88
LG,Donovan Jackson,23,75
C,Ryan Kelly,33,80
RT,Brian O'Neill,31,86
DT,Javon Hargrave,33,80
DT,Jalen Redmond,27,76
RE,Jonathan Greenard,29,86
LE,Andrew Van Ginkel,31,84
MLB,Blake Cashman,30,80
CB,Byron Murphy Jr.,28,82
CB,Isaiah Rodgers,28,76
SS,Harrison Smith,37,80
FS,Josh Metellus,28,80
K,Will Reichard,25,82`,
  ATL: `QB,Michael Penix Jr.,26,78
QB,Kirk Cousins,38,74
HB,Bijan Robinson,24,95,X
WR,Drake London,25,89,S
WR,Darnell Mooney,28,77
TE,Kyle Pitts,26,79
LT,Jake Matthews,34,83
LG,Matthew Bergeron,26,78
RG,Chris Lindstrom,29,90,S
RT,Kaleb McGary,31,80
DT,Ruke Orhorhoro,24,73
RE,Jalon Walker,22,77,S
LE,James Pearce Jr.,22,76
MLB,Kaden Elliss,31,78
CB,A.J. Terrell,28,85
CB,Mike Hughes,30,75
SS,Jessie Bates III,29,88
K,Younghoe Koo,32,74`,
  CAR: `QB,Bryce Young,25,76
HB,Chuba Hubbard,27,80
HB,Rico Dowdle,28,78
WR,Tetairoa McMillan,23,83,S
WR,Xavier Legette,25,74
TE,Ja'Tavion Sanders,23,72
LT,Ikem Ekwonu,26,79
LG,Damien Lewis,29,81
C,Austin Corbett,31,74
RG,Robert Hunt,30,84
RT,Taylor Moton,32,80
DT,Derrick Brown,28,89,S
RE,Nic Scourton,22,73
MLB,Shaq Thompson,32,74
CB,Jaycee Horn,27,87,S
CB,Chau Smith-Wade,24,74
SS,Tre'von Moehrig,27,80
K,Ryan Fitzgerald,25,74`,
  NO: `QB,Tyler Shough,26,73
HB,Alvin Kamara,31,80
WR,Chris Olave,26,84
WR,Rashid Shaheed,27,78
TE,Juwan Johnson,29,76
LT,Kelvin Banks Jr.,22,76,S
C,Erik McCoy,29,82
RT,Taliese Fuaga,24,82
DT,Bryan Bresee,25,79
RE,Chase Young,29,80
LE,Carl Granderson,30,79
MLB,Demario Davis,37,84
CB,Alontae Taylor,27,77
CB,Kool-Aid McKinstry,24,76
SS,Justin Reid,29,80
K,Blake Grupe,27,76`,
  TB: `QB,Baker Mayfield,31,85
HB,Bucky Irving,24,85,S
WR,Emeka Egbuka,24,84,S
WR,Chris Godwin,30,81
WR,Mike Evans,33,84
TE,Cade Otton,27,76
LT,Tristan Wirfs,27,95,SS
C,Graham Barton,24,80
RG,Cody Mauch,27,77
RT,Luke Goedeke,28,80
DT,Vita Vea,31,88
DT,Calijah Kancey,25,81
ROLB,Yaya Diaby,27,80
MLB,Lavonte David,36,80
CB,Jamel Dean,29,79
CB,Zyon McCollum,27,79
SS,Antoine Winfield Jr.,28,86
K,Chase McLaughlin,30,84`,
  ARI: `QB,Kyler Murray,29,80
HB,James Conner,31,80
HB,Trey Benson,24,74
WR,Marvin Harrison Jr.,24,83,S
WR,Michael Wilson,26,76
TE,Trey McBride,26,93,SS
LT,Paris Johnson Jr.,25,82
LG,Evan Brown,30,75
RT,Jonah Williams,30,75
DT,Walter Nolen,23,76,S
DT,Calais Campbell,40,77
RE,Josh Sweat,29,81
LE,Zaven Collins,27,74
MLB,Mack Wilson,29,75
CB,Will Johnson,23,78,S
CB,Max Melton,24,75
SS,Budda Baker,30,87
K,Chad Ryland,27,76`,
  LAR: `QB,Matthew Stafford,38,86
HB,Kyren Williams,26,86
WR,Puka Nacua,25,94,X
WR,Davante Adams,33,85
TE,Tyler Higbee,33,74
TE,Terrance Ferguson,23,72
LT,Alaric Jackson,28,80
LG,Steve Avila,26,79
RT,Rob Havenstein,34,79
DT,Kobie Turner,27,86
DT,Poona Ford,31,82
RE,Jared Verse,25,88,S
LE,Byron Young,28,84
MLB,Nate Landman,28,77
CB,Darious Williams,33,76
CB,Cobie Durant,28,77
FS,Kamren Kinchens,24,79
K,Joshua Karty,25,77`,
  SF: `QB,Brock Purdy,26,87
HB,Christian McCaffrey,30,90,S
WR,Brandon Aiyuk,28,80
WR,Jauan Jennings,29,80
WR,Ricky Pearsall,26,79
TE,George Kittle,33,91,S
LT,Trent Williams,38,93,S
C,Jake Brendel,32,76
RT,Colton McKivitz,30,75
DT,Mykel Williams,22,77,S
RE,Nick Bosa,29,91,S
LE,Bryce Huff,28,75
MLB,Fred Warner,30,95,X
LOLB,Dre Greenlaw,29,78
CB,Deommodore Lenoir,27,84
CB,Renardo Green,25,77
FS,Malik Mustapha,24,78
K,Eddy Pineiro,31,80`,
  SEA: `QB,Sam Darnold,29,84
HB,Kenneth Walker III,26,84
WR,Jaxon Smith-Njigba,24,93,SS
WR,Cooper Kupp,33,79
TE,AJ Barner,24,75
LT,Charles Cross,26,85
C,Jalen Sundell,26,73
LG,Grey Zabel,23,76
RT,Abraham Lucas,28,78
DT,Leonard Williams,32,87
DT,Byron Murphy II,24,82
RE,DeMarcus Lawrence,34,82
LE,Boye Mafe,27,79
MLB,Ernest Jones IV,27,84
CB,Devon Witherspoon,26,90,S
CB,Riq Woolen,27,79
SS,Julian Love,28,80
FS,Nick Emmanwori,22,78,S
K,Jason Myers,35,82`,
};

/**
 * Quarterback style for seeded QBs (approximate). Archetype sets run tendency:
 * Scrambler and Improviser run more, Field General and Strong Arm run less.
 * The numbers are SPD/ACC/AGI estimates; TRK/BCV matter for goal-line runs.
 */
export const QB_PROFILES: Record<string, { archetype: string; SPD: number; ACC: number; AGI: number; TRK?: number; BCV?: number }> = {
  'Lamar Jackson': { archetype: 'Scrambler', SPD: 96, ACC: 96, AGI: 95, BCV: 88 },
  'Jayden Daniels': { archetype: 'Scrambler', SPD: 93, ACC: 92, AGI: 90, BCV: 80 },
  'Kyler Murray': { archetype: 'Scrambler', SPD: 93, ACC: 94, AGI: 93, BCV: 80 },
  'Justin Fields': { archetype: 'Scrambler', SPD: 92, ACC: 90, AGI: 86, TRK: 75, BCV: 78 },
  'Jalen Hurts': { archetype: 'Improviser', SPD: 86, ACC: 87, AGI: 84, TRK: 88, BCV: 84 },
  'Josh Allen': { archetype: 'Improviser', SPD: 86, ACC: 86, AGI: 82, TRK: 90, BCV: 82 },
  'Jaxson Dart': { archetype: 'Scrambler', SPD: 87, ACC: 87, AGI: 84, TRK: 76 },
  'Drake Maye': { archetype: 'Improviser', SPD: 84, ACC: 84, AGI: 80, TRK: 72 },
  'Caleb Williams': { archetype: 'Improviser', SPD: 84, ACC: 85, AGI: 84 },
  'Bo Nix': { archetype: 'Improviser', SPD: 82, ACC: 83, AGI: 80 },
  'Cam Ward': { archetype: 'Improviser', SPD: 80, ACC: 82, AGI: 82 },
  'Daniel Jones': { archetype: 'Improviser', SPD: 84, ACC: 83, AGI: 78 },
  'Patrick Mahomes': { archetype: 'Improviser', SPD: 79, ACC: 82, AGI: 82 },
  'Bryce Young': { archetype: 'Improviser', SPD: 80, ACC: 83, AGI: 84 },
  'J.J. McCarthy': { archetype: 'Improviser', SPD: 80, ACC: 81, AGI: 78 },
  'Russell Wilson': { archetype: 'Improviser', SPD: 76, ACC: 80, AGI: 79 },
  'Baker Mayfield': { archetype: 'Improviser', SPD: 74, ACC: 78, AGI: 78 },
  'Trevor Lawrence': { archetype: 'Strong Arm', SPD: 80, ACC: 79, AGI: 74 },
  'Jordan Love': { archetype: 'Strong Arm', SPD: 76, ACC: 78, AGI: 74 },
  'Justin Herbert': { archetype: 'Strong Arm', SPD: 78, ACC: 78, AGI: 72 },
  'Sam Darnold': { archetype: 'Strong Arm', SPD: 76, ACC: 78, AGI: 74 },
  'Michael Penix Jr.': { archetype: 'Strong Arm', SPD: 68, ACC: 72, AGI: 68 },
  'Matthew Stafford': { archetype: 'Strong Arm', SPD: 58, ACC: 64, AGI: 62 },
  'Joe Burrow': { archetype: 'Field General', SPD: 72, ACC: 76, AGI: 74 },
  'C.J. Stroud': { archetype: 'Field General', SPD: 76, ACC: 78, AGI: 76 },
  'Brock Purdy': { archetype: 'Field General', SPD: 74, ACC: 78, AGI: 78 },
  'Dak Prescott': { archetype: 'Field General', SPD: 72, ACC: 76, AGI: 72 },
  'Jared Goff': { archetype: 'Field General', SPD: 58, ACC: 64, AGI: 62 },
  'Tua Tagovailoa': { archetype: 'Field General', SPD: 64, ACC: 70, AGI: 70 },
  'Geno Smith': { archetype: 'Field General', SPD: 72, ACC: 74, AGI: 70 },
  'Aaron Rodgers': { archetype: 'Field General', SPD: 58, ACC: 64, AGI: 62 },
  'Kirk Cousins': { archetype: 'Field General', SPD: 55, ACC: 60, AGI: 58 },
  'Shedeur Sanders': { archetype: 'Field General', SPD: 72, ACC: 76, AGI: 74 },
  'Tyler Shough': { archetype: 'Strong Arm', SPD: 72, ACC: 74, AGI: 70 },
};
