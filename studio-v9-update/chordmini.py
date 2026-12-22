# Optional control only; run from the pinned ChordMini checkout, with its root in PYTHONPATH.
import pathlib,sys,json,hashlib,time,torch
from src.evaluation import test_labeled_audio as api
root=pathlib.Path(__file__).resolve().parent
sys.argv=[sys.argv[0],'--model_type','ChordNet','--checkpoint','checkpoints/2e1d_model_best.pth','--use_overlap','--use_gaussian','--vote_aggregation','logit','--smooth_predictions']
a=api.parse_args()
sha=lambda p:hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
assert sha(a.checkpoint)=='ecc3de5e7b5b4affdd8e903106e11c24440631e5f43cf22d2a5975b3f160229a'
api.set_random_seed(a.seed,include_python_random=True)
c=api.HParams.load(a.config)
a.seq_len=int(api._cfg(c,'model','seq_len',api._cfg(c,'model','timestep',api._cfg(c,'training','seq_len',108))))
model,_,_=api.load_model(a.checkpoint,a.model_type,c,torch.device('cpu'),a)
mean,std=api._extract_norm_stats(a.checkpoint)
vocab,rev=api._extract_vocab(a.checkpoint)
model.idx_to_chord=vocab
model.eval()
for file in sorted((root/'public/audio').glob('*.m4a')):
    start=time.process_time()
    features,step=api._extract_song_features(str(file),c)
    pred=api.predict_sliding_windows(model,features,mean,std,a.seq_len,a.window_batch_size,a.model_type,len(rev),vote_aggregation=a.vote_aggregation,use_overlap=a.use_overlap,overlap_ratio=a.overlap_ratio,smooth_logits=a.smooth_logits,smooth_predictions=a.smooth_predictions,kernel_size=a.kernel_size,use_gaussian=a.use_gaussian,chordnet_default_overlap_ratio=api.CHORDNET_EVAL_OVERLAP_RATIO,use_chordnet_defaults=True)
    events=[]
    for i,x in enumerate(pred):
        label=vocab[int(x)]
        if not events or events[-1]['id']!=label:events.append({'id':label,'start':i*step})
        events[-1]['end']=(i+1)*step
    result=dict(sha256=sha(file),model='ChordMini ChordNet 2E1D',checkpoint=sha(a.checkpoint),step=step,cpu=time.process_time()-start,events=events)
    print(file,len(events),events[:9],result['cpu'])
    (root/'public/bench'/('chordnet-'+file.stem+'.json')).write_text(json.dumps(result,indent=2))
