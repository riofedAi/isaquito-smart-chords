import subprocess as sp, zipfile, pathlib, hashlib
base=pathlib.Path('/tmp/astra-corpus'); base.mkdir(exist_ok=True)
def fetch(url,*args):
    return sp.check_output(['curl','-fsSL','--retry','3',*args,url])
voice=fetch('https://raw.githubusercontent.com/Jakobovski/free-spoken-digit-dataset/master/recordings/3_jackson_0.wav')
assert hashlib.sha256(voice).hexdigest()=='5152a17feb7dba43cfabdb4284262004da3038d5c02a6a5282e851b7ad2bb2e2'
pathlib.Path('/tmp/voice.wav').write_bytes(voice)
url='https://zenodo.org/records/10839767/files/Schubert_Winterreise_Dataset_v2-1.zip'
with open(base/'swd.zip','w+b') as tmp:
    tmp.seek(516880038); tmp.write(fetch(url,'-r','516880038-517380037'));tmp.flush()
    z=zipfile.ZipFile(tmp)
    for k in ('04','05'):
        for prefix,ext in [('01_RawData/audio_wav/','wav'),('02_Annotations/ann_audio_chord/','csv')]:
            name='Schubert_D911-'+k+'_HU33.'+ext; item=z.getinfo(prefix+name); i=item.header_offset
            data=fetch(url,'-r',f'{i}-{i+item.compress_size+1024}')
            tmp.seek(i);tmp.write(data);tmp.flush(); (base/name).write_bytes(z.read(item))
for track in ['HereComesTheSun_Beatles_1969-AbbeyRoad-07','PennyLane_Beatles_1967-MagicalMysteryTour-09','ObLaDiObLaDa_Beatles_1968-TheBeatlesTheWhiteAlbumDisc1-04','LetItBe_Beatles_1970-LetItBe-06']:
    for suffix in ['.wav','_Chords_simplified.csv']:
        (base/(track.split('_')[0]+suffix[-4:])).write_bytes(fetch('https://www.audiolabs-erlangen.de/resources/MIR/FMP/data/C5/FMP_C5_Audio_Beatles_'+track+suffix))
