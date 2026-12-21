"""Offline training only. Chronological 60/20/20, validation threshold, untouched test."""
import argparse, csv, hashlib, json, os, platform, ipaddress, re
from datetime import datetime, timezone
from pathlib import Path
import joblib
import numpy as np
import sklearn
from sklearn.metrics import average_precision_score, brier_score_loss, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score
import algorithms
from features import SCHEMA, NAMES, CATEGORIES, CHANNELS, CARD_PRESENT, CURRENCY, engineer, parse_time, parse_bool, default_rule_score
from thresholds import select_f1_threshold
from simulation import synthetic

ROOT=Path(__file__).resolve().parent
REAL_CARD_MESSAGE='Không nhập số thẻ thật. Dùng mã thử nghiệm, ví dụ tok_demo_01.'

def real_card_number(value):
    """True when the id is 12-19 digits (spaces/dashes ignored) passing the Luhn check, i.e. looks like a real PAN."""
    digits=re.sub(r'[\s-]','',str(value))
    if not re.fullmatch(r'\d{12,19}',digits):return False
    total=0
    for i,d in enumerate(int(c) for c in reversed(digits)):
        if i%2:d=d*2-9 if d>4 else d*2
        total+=d
    return total%10==0

def load_csv(path):
    with open(path,encoding='utf-8-sig',newline='') as f:rows=list(csv.DictReader(f))
    required={'userId','cardId','amount','currency','merchant','category','country','deviceId','ipAddress','channel','threeDsVerified','merchantCountry','timestamp','label'}
    if not rows or not required.issubset(rows[0]):raise ValueError('CSV columns required: '+','.join(sorted(required)))
    for r in rows:
        r['amount']=float(r['amount']);r['label']=int(r['label']);r['timestamp']=parse_time(r['timestamp']).isoformat();r['threeDsVerified']=parse_bool(r['threeDsVerified'])
        if r['currency']!=CURRENCY or not np.isfinite(r['amount']) or not 0<r['amount']<=1e7 or r['label'] not in (0,1):raise ValueError('USD, positive finite amount and binary verified label required')
        if any(not str(r[k]).strip() for k in required-{'label','amount','threeDsVerified'}):raise ValueError('Required field is empty')
        if r['category'] not in CATEGORIES or not re.fullmatch('[A-Z]{2}',r['country']) or not re.fullmatch('[A-Z]{2}',r['merchantCountry']):raise ValueError('Category or country does not match API schema')
        if r['channel'] not in CHANNELS or (r['channel']==CARD_PRESENT and r['threeDsVerified']):raise ValueError('Channel must be CARD_PRESENT/CARD_NOT_PRESENT; 3-D Secure only applies to CARD_NOT_PRESENT')
        if not 4<=len(r['cardId'].strip())<=64:raise ValueError('cardId must be a 4-64 character test token, never a real card number')
        if real_card_number(r['cardId']):raise ValueError(REAL_CARD_MESSAGE)
        r['userId']=r['userId'].strip();r['deviceId']=r['deviceId'].strip();r['cardId']=r['cardId'].strip();r['ipAddress']=str(ipaddress.ip_address(r['ipAddress']))
    return sorted(rows,key=lambda r:parse_time(r['timestamp']))

def metrics(y,p,threshold):
    pred=np.asarray(p)>=threshold
    return dict(precision=float(precision_score(y,pred,zero_division=0)),recall=float(recall_score(y,pred,zero_division=0)),f1=float(f1_score(y,pred,zero_division=0)),prAuc=float(average_precision_score(y,p)),rocAuc=float(roc_auc_score(y,p)),confusionMatrix=confusion_matrix(y,pred,labels=[0,1]).tolist(),threshold=float(threshold),reviewRate=float(pred.mean()))

def chronological_bounds(times):
    """60/20/20 boundaries over sorted times; identical timestamps stay in one partition."""
    n=len(times);a=int(n*.6);b=int(n*.8)
    while a<n and times[a]==times[a-1]:a+=1
    b=max(b,a+1)
    while b<n and times[b]==times[b-1]:b+=1
    return a,b

def bootstrap(y,scores,threshold,rounds=1000,seed=0):
    """Percentile 95% intervals of test PR-AUC and F1 at the fixed validation threshold."""
    y,scores=np.asarray(y),np.asarray(scores);rng=np.random.default_rng(seed);ap,f1=[],[]
    for _ in range(rounds):
        i=rng.integers(0,len(y),len(y))
        if y[i].sum()==0:continue
        p=scores[i]>=threshold;tp=(p&(y[i]==1)).sum()
        ap.append(average_precision_score(y[i],scores[i]));f1.append(2*tp/(p.sum()+y[i].sum()))
    q=lambda v:[float(np.percentile(v,2.5)),float(np.percentile(v,97.5))]
    return dict(prAuc95=q(ap),f195=q(f1),rounds=len(ap))

def rule_scores(X):
    return np.array([default_rule_score(dict(zip(NAMES,row))) for row in X])

def protocol(X,y,a,b,algorithm,seed):
    """Fit on train, threshold on validation, score test once."""
    for subset in [y[:a],y[a:b],y[b:]]:
        if len(set(subset.tolist()))!=2:raise ValueError('Each chronological partition must contain both classes; supply more representative data')
    model=algorithms.build(algorithm,seed);model.fit(X[:a],y[:a])
    val=model.predict_proba(X[a:b])[:,1];selection=select_f1_threshold(y[a:b],val)
    return model,val,selection,model.predict_proba(X[b:])[:,1]

def fit_report(X,y,times,source,seed,art,limitations,dataset_sha,extra=None,algorithm=algorithms.DEFAULT,bounds=None,rounds=1000):
    """Shared schema-2 pipeline on prepared features: chronological split, validation F1 threshold, untouched test."""
    if len(y)<500:raise ValueError('At least 500 chronological samples are required')
    if bounds:a,b,method=bounds
    else:a,b=chronological_bounds(times);method='chronological 60/20/20; equal timestamps kept together'
    model,val,selection,prob=protocol(X,y,a,b,algorithm,seed);threshold=selection['threshold']
    parameters={k:v for k,v in model.get_params().items() if isinstance(v,(int,float,str,bool,type(None)))}
    rules=rule_scores(X);rule_selection=select_f1_threshold(y[a:b],rules[a:b])
    rule_test=metrics(y[b:],rules[b:],rule_selection['threshold'])
    rules_baseline=dict(description='max of default rule scores (features.default_rule_score); threshold chosen on validation like the model',**{k:rule_test[k] for k in ('precision','recall','f1','prAuc','rocAuc','reviewRate','threshold','confusionMatrix')})
    version=datetime.now(timezone.utc).strftime(f'{algorithm}-%Y%m%dT%H%M%SZ');art.mkdir(parents=True,exist_ok=True)
    report=dict(modelVersion=version,algorithm=algorithms.name(algorithm),algorithmKey=algorithm,featureSchemaVersion=SCHEMA,featureNames=NAMES,datasetSource=source,datasetSha256=dataset_sha,trainedAt=datetime.now(timezone.utc).isoformat(),seed=seed,
        split=dict(train=a,validation=b-a,test=len(y)-b,method=method),fraudRate=float(y.mean()),
        validationMetrics=metrics(y[a:b],val,threshold),testMetrics=metrics(y[b:],prob,threshold),thresholdSelection=selection,
        brier=float(brier_score_loss(y[b:],prob)),bootstrap=bootstrap(y[b:],prob,threshold,rounds),rulesBaseline=rules_baseline,
        featureMedians=dict(zip(NAMES,np.median(X[:a],axis=0).astype(float).tolist())),
        limitations=limitations+['Model score is not a calibrated probability; brier is reported on raw scores for comparison only.','Stored historical features include only earlier transactions, never labels.','AI threshold maximizes validation F1 and sits in the middle of its validation score gap; Hybrid reviews when rules OR AI request review. Full RiskSignals Hybrid performance is not measured by this model-only report.','Explanations replace one feature at a time with its training median; they describe the model, not causes of fraud.'],
        runtime=dict(python=platform.python_version(),sklearn=sklearn.__version__,numpy=np.__version__),parameters=parameters,**(extra or {}))
    bundle=dict(model=algorithms.for_inference(model),metadata=report)
    tmp=art/'model.tmp';joblib.dump(bundle,tmp);os.replace(tmp,art/'model.joblib')
    (art/'metrics.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    return report

def matrix(rows):
    return np.array([[f[k] for k in NAMES] for f in engineer(rows)],dtype=np.float64),np.array([r['label'] for r in rows])

def seed_stability(samples,seeds,algorithm):
    """Retrain on independently generated synthetic datasets; spread shows dependence on the data drawn."""
    runs=[]
    for s in seeds:
        rows=synthetic(samples,s);X,y=matrix(rows);a,b=chronological_bounds([r['timestamp'] for r in rows])
        _,_,selection,prob=protocol(X,y,a,b,algorithm,s);m=metrics(y[b:],prob,selection['threshold'])
        runs.append(dict(seed=s,f1=m['f1'],prAuc=m['prAuc'],threshold=selection['threshold']))
    stat=lambda k:dict(mean=float(np.mean([r[k] for r in runs])),std=float(np.std([r[k] for r in runs])),min=float(np.min([r[k] for r in runs])),max=float(np.max([r[k] for r in runs])))
    return dict(seeds=list(seeds),samples=samples,f1=stat('f1'),prAuc=stat('prAuc'),threshold=stat('threshold'),runs=runs)

def train_and_save(rows,source,seed,art,limitations,algorithm=algorithms.DEFAULT,extra=None):
    X,y=matrix(rows)
    report=fit_report(X,y,[r['timestamp'] for r in rows],source,seed,art,limitations,hashlib.sha256(json.dumps(rows,sort_keys=True).encode()).hexdigest(),extra=extra,algorithm=algorithm)
    data=ROOT/'data' if art==ROOT/'artifacts' else art;data.mkdir(parents=True,exist_ok=True)
    with (data/'training_transactions.csv').open('w',encoding='utf-8',newline='') as f:w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
    return report

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--csv',type=Path);parser.add_argument('--synthetic',action='store_true');parser.add_argument('--samples',type=int,default=8000);parser.add_argument('--seed',type=int,default=42);parser.add_argument('--output-dir',type=Path,default=ROOT/'artifacts')
    parser.add_argument('--algorithm',choices=list(algorithms.ALGORITHMS),default=algorithms.DEFAULT,help='default chosen by compare_card.py')
    parser.add_argument('--stability-seeds',type=int,default=0,help='synthetic only: also retrain on N other synthetic seeds and report the spread')
    args=parser.parse_args()
    if bool(args.csv)==bool(args.synthetic):parser.error('Choose exactly one of --csv FILE or --synthetic')
    if args.synthetic and args.samples<1000:parser.error('Use at least 1000 synthetic samples')
    if args.stability_seeds and not args.synthetic:parser.error('--stability-seeds needs --synthetic')
    rows=load_csv(args.csv) if args.csv else synthetic(args.samples,args.seed)
    extra=dict(seedStability=seed_stability(args.samples,range(args.seed+1,args.seed+1+args.stability_seeds),args.algorithm)) if args.stability_seeds else None
    limitation='Synthetic results do not demonstrate real-world fraud performance.' if args.synthetic else 'CSV labels, provenance and representativeness require independent verification.'
    report=train_and_save(rows,'csv' if args.csv else 'synthetic',args.seed,args.output_dir,[limitation],args.algorithm,extra)
    print(json.dumps({k:report[k] for k in ['modelVersion','algorithm','datasetSource','split','testMetrics','bootstrap','brier','rulesBaseline']},ensure_ascii=False,indent=2))
if __name__=='__main__':main()
