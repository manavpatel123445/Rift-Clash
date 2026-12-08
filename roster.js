export const series = [
  "Naruto Shippuden",
  "One Piece",
  "Dragon Ball Z",
  "Bleach",
];
// Each signature specifies its delivery, reach in arena units, and impact color.
const entries = [
  `Naruto Uzumaki|Rasengan|rush|7|53dcff|ff842d
Sasuke Uchiha|Chidori|rush|9|8daaff|596492
Sakura Haruno|Cherry Blossom Impact|nova|6|ff9cb9|c64165
Kakashi Hatake|Lightning Blade|rush|8|a9edff|546c5a
Gaara|Sand Burial|field|11|f5bc77|903d47
Rock Lee|Leaf Hurricane|nova|4|87eb92|37805e
Hinata Hyuga|Twin Lion Fists|burst|7|b997ff|b2a2cf
Shikamaru Nara|Shadow Stitching|field|12|917fc9|63705a
Neji Hyuga|Eight Trigrams Rotation|nova|5|9be4ff|c4bc9e
Might Guy|Daytime Tiger|wave|10|b6f3db|326d4b
Madara Uchiha|Shattered Heaven|field|13|ef875a|853d49
Pain|Almighty Push|nova|8|eab6ff|433646
Orochimaru|Striking Shadow Snakes|burst|9|c9a5ff|c9bd99
Obito Uchiha|Kamui Rift|field|10|a69cfd|646176
Itachi Uchiha|Amaterasu|field|9|aa76ce|463541
Kisame Hoshigaki|Water Shark Bomb|wave|12|53b8ef|404359
Deidara|Clay Bird Barrage|burst|13|ffdf78|524754
Sasori|Iron Sand Shower|burst|11|9c839f|723f48
Hidan|Triple Scythe Sweep|nova|5|ee657a|463848
Kakuzu|Searing Migraine|wave|14|ff9267|4c4c43`,
  `Monkey D. Luffy|Gum-Gum Red Hawk|rush|8|ff8254|dc4144
Roronoa Zoro|Three Thousand Worlds|nova|6|89efd2|357755
Nami|Thunderbolt Tempo|field|12|ffdd52|df9f44
Sanji|Diable Jambe|rush|9|ffac47|253858
Tony Tony Chopper|Heavy Gong|rush|5|eca1b2|cd7898
Nico Robin|Gigantesco Mano|field|8|db99e5|684d93
Franky|Radical Beam|wave|14|a4edff|5996ac
Brook|Soul Parade|rush|11|c7fdff|43344c
Usopp|Green Star Barrage|burst|13|a9e26d|97804d
Jinbe|Shark Brick Fist|wave|8|79cdff|da9867
Crocodile|Desert Spada|wave|12|e8bc69|887e54
Donquixote Doflamingo|Overheat String|wave|15|ff90c7|d65c99
Rob Lucci|Six King Gun|burst|6|d7edff|4a454e
Enel|El Thor|field|14|a3e9ff|e7d7b0
Gecko Moria|Brick Bat Swarm|burst|10|ad79e1|805384
Marshall D. Teach|Black Vortex|field|10|a183db|733739
Sakazuki|Great Eruption|field|11|ff6746|be4c45
Kaido|Thunder Bagua|rush|7|bd8efa|59518a
Charlotte Linlin|Ikoku Sovereignty|wave|13|ffb6d7|d46f94
Arlong|Shark on Darts|rush|10|7bbadd|787ca3`,
  `Goku|Kamehameha|wave|15|6fe8ff|ed7832
Vegeta|Final Flash|wave|14|ffe77a|385b9b
Gohan|Masenko|wave|11|ffe592|7554a6
Piccolo|Special Beam Cannon|wave|16|e6b8ff|75528d
Future Trunks|Burning Attack|burst|12|ffb375|617cab
Krillin|Destructo Disc|wave|13|fff27d|d97239
Tien Shinhan|Tri-Beam|field|12|b5ffa5|517859
Yamcha|Wolf Fang Fist|rush|7|8be3ff|cd713a
Chiaotzu|Telekinetic Bind|field|8|a8e5f5|777e65
Goten|Kamekameha|burst|10|7cccff|f49546
Frieza|Death Ball|field|13|db88ff|b8a1cb
Cell|Perfect Barrier|nova|7|9ffd97|63975e
Majin Buu|Chocolate Beam|wave|10|ffade0|c87d9a
Broly|Eraser Cannon|burst|11|a1ff59|94834c
Raditz|Double Sunday|burst|9|b68bff|87634d
Nappa|Giant Storm|nova|6|ffce81|665b42
Captain Ginyu|Milky Cannon|burst|13|e692fb|8f6ca4
Android 17|Android Barrier|nova|5|9affd8|526461
Android 18|Infinity Bullet|burst|14|ffbd88|657fab
Dabura|Evil Impulse|wave|12|ff7979|6b80a1`,
  `Ichigo Kurosaki|Getsuga Tensho|wave|13|a3c8ff|374052
Rukia Kuchiki|White Moon|field|10|c5f7ff|53546a
Byakuya Kuchiki|Senbonzakura|burst|12|ffa4cd|b5b4bf
Renji Abarai|Zabimaru Sweep|wave|9|fa8a76|573d49
Toshiro Hitsugaya|Hyōrinmaru|wave|12|8fe5ff|9baab7
Kenpachi Zaraki|Kendo Cleave|rush|8|fff08d|514952
Yoruichi Shihoin|Thunder Shunko|rush|10|cea2ff|765881
Uryu Ishida|Licht Regen|burst|14|9ccfff|c7c7db
Orihime Inoue|Koten Zanshun|rush|6|ffd887|af7990
Soi Fon|Suzumebachi Sting|rush|7|f5cd60|5e586d
Sosuke Aizen|Black Coffin|field|12|b887ed|bbb2bb
Grimmjow Jaegerjaquez|Pantera Claw|rush|9|8adfff|9aa9bb
Ulquiorra Cifer|Lanza del Relampago|burst|13|75ffd2|a2ada9
Coyote Starrk|Cero Metralleta|burst|15|8cbbff|9b8f82
Baraggan Louisenbairn|Respira|nova|8|be8ce7|6f626f
Tier Harribel|Cascada|field|11|70edff|abb7ad
Nnoitra Gilga|Santa Teresa Reap|nova|6|ffe88c|b4a89f
Szayelaporro Granz|Fornicaras Bloom|field|9|fd9dbf|c1a6b9
Gin Ichimaru|Shinso Spear|wave|16|b8eaff|b7b4ca
Kaname Tosen|Enma Korogi|nova|7|9b83d9|665174`,
];
export const roster = entries.flatMap((group, s) =>
  group.split("\n").map((line, i) => {
    const [name, move, kind, range, glow, coat] = line.split("|");
    return {
      id: s * 20 + i,
      name,
      move,
      kind,
      range: +range,
      glow: "#" + glow,
      coat: "#" + coat,
      series: s,
      villain: i >= 10,
      recovery: 2.6 + (i % 5) * 0.15,
    };
  }),
);
