/** Small word lists that point to a theme. A theme is named only when at least two of its words are used. */
const T = (id: string, name: string, list: string) => ({ id, name, words: new Set(list.split(/\s+/).filter(Boolean)) });

export const THEMES = [
  T('love', 'Love and longing', 'love lover loving kiss heart hearts hold baby darling miss missing want need yours mine touch arms lips sweet together'),
  T('loss', 'Loss and leaving', 'gone leave leaving left goodbye lost lose losing alone lonely empty miss missing without away tears cry crying ghost'),
  T('home', 'Home and belonging', 'home house porch door doors room rooms kitchen kettle window windows bed roof yard hallway coat table walls wall stairs town'),
  T('time', 'Time and waiting', 'time clock hour hours minute minutes year years day days evening tonight morning yesterday tomorrow wait waited waiting slow late forever someday season'),
  T('night', 'Night and dark', 'night nights dark darkness midnight moon stars shadow shadows black sleep dream dreams dreaming'),
  T('light', 'Light', 'light lights sun sunlight shine shining bright glow candle lamp daylight'),
  T('fire', 'Fire and heat', 'fire fires burn burning burned flame flames heat smoke ash ashes spark sparks hot blaze'),
  T('water', 'Water and weather', 'rain water river sea ocean wave waves storm flood drown drowning tide cold snow wind'),
  T('road', 'Roads and moving on', 'road roads drive driving car cars highway mile miles run running train leave leaving go wheel wheels street streets journey'),
  T('body', 'The body', 'hands hand eyes face skin bones blood mouth breath breathe chest heart'),
  T('faith', 'Faith and fate', 'god heaven hell pray prayer angel angels soul souls sin grace faith believe devil church'),
  T('money', 'Money and work', 'money cash rich poor pay paid dollar dollars gold work job rent price cost'),
  T('conflict', 'Conflict and anger', 'fight fighting war hate rage angry blame break broke broken scream screaming enemy hurt'),
  T('freedom', 'Freedom and escape', 'free freedom fly flying wings escape run break open sky wild'),
  T('memory', 'Memory', 'remember remembered memory memories letter letters photo photos photograph photographs yesterday old'),
];
