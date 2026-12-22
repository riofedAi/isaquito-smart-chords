const flats={Cb:"B",Db:"C#",Eb:"D#",Fb:"E",Gb:"F#",Ab:"G#",Bb:"A#","E#":"F","B#":"C"};
const suffix={maj:"",min:"m",min7:"m7",hdim7:"m7b5",dim:"dim",aug:"aug","7":"7",maj7:"maj7",
 sus4:"sus4",sus2:"sus2",maj6:"6",min6:"m6","9":"9",maj9:"maj9",min9:"m9"};
export function chordnetLabel(raw){
 const [body,rawBass]=raw.split("/"),[r,q="maj"]=body.split(":");
 if(r==="N"||r==="X")return r;
 return (flats[r]??r)+(suffix[q]??(":"+q))+(rawBass?"/"+(flats[rawBass]??rawBass):"");
}
