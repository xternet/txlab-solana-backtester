import type { DrawingKind } from 'lightweight-charts-drawing';

export const primary: {kind:DrawingKind;label:string;path:string}[]=[
    {kind:'trend-line',label:'Trend line',path:'M7 17 17 7M7 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm14-12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z'},
    {kind:'horizontal-line',label:'Horizontal level',path:'M3 12h18m-9-2v4'},
    {kind:'vertical-line',label:'Vertical marker',path:'M12 3v18m-2-9h4'},
    {kind:'rectangle',label:'Rectangle',path:'M4 5h16v14H4z'},
    {kind:'price-range',label:'Measure range',path:'m3 16 13-13 5 5L8 21zM9 10l2 2m1-5 2 2m1-5 2 2m-11 7 2 2'}
  ];
export const groups: {label:string;tools:[DrawingKind,string][]}[]=[
    {label:'Lines and channels',tools:[
      ['ray','Ray'],['horizontal-ray','Horizontal ray'],['extended-line','Extended line'],
      ['parallel-channel','Parallel channel'],['pitchfork','Pitchfork']
    ]},
    {label:'Fibonacci',tools:[
      ['fib-retracement','Fib retracement'],['trend-based-fib-extension','Trend-based fib extension'],
      ['fib-time-zone','Fib time zones'],['fib-channel','Fib channel']
    ]},
    {label:'Shapes',tools:[
      ['arrow','Arrow'],['circle','Circle'],['ellipse','Ellipse'],['triangle','Triangle'],['brush','Brush']
    ]},
    {label:'Measurement',tools:[
      ['date-range','Time range'],['date-and-price-range','Time and value range'],
      ['info-line','Info line'],['trend-angle','Trend angle']
    ]}
  ];

export const legacyDefaults: DrawingKind[]=[
  'trend-line','horizontal-line','vertical-line','rectangle','price-range',
  'horizontal-ray','parallel-channel','fib-retracement','arrow','brush','date-range'
];
const primaryGroup: {label:string;tools:[DrawingKind,string][]}={
  label:'Common tools',tools:primary.map(({kind,label})=>[kind,label])
};
export const toolGroups=[primaryGroup,...groups];
export const descriptions=new Map(toolGroups.flatMap(group=>group.tools));
export const defaults=[...new Set([...legacyDefaults,...descriptions.keys()])];
const icons:Partial<Record<DrawingKind,string>>={
  'horizontal-ray':'M4 12h16m-4-4 4 4-4 4M4 10v4',
  'parallel-channel':'M3 16 17 4M7 20 21 8M5 18 19 6',
  'fib-retracement':'M4 6h16M4 11h12M4 15h14M4 19h8m0-16-5 18',
  arrow:'M4 19 20 4m-9 0h9v9',
  brush:'m14 14 6-7a2 2 0 0 0-3-3l-7 6m4 4c0 3-2 5-6 5H4c1-1 1-3 2-4 1-2 4-3 6-2z',
  'date-range':'M4 5v14m16-14v14M4 12h16m-3-3 3 3-3 3M7 9l-3 3 3 3',
  ray:'M4 19 20 4m-7 0h7v7',
  'extended-line':'M3 18 21 6m-15 7-3 5h6m6-12h6l-3 5',
  pitchfork:'M5 19 17 7m-9 1 8 8m-11-3 10-10m-1 16 7-7',
  'trend-based-fib-extension':'M3 19 10 5 15 13 21 4m-8 12h8m-6 4h6',
  'fib-time-zone':'M4 5v14m4-14v14m5-14v14m7-14v14',
  'fib-channel':'M3 17 20 6m-17 8L17 5m-10 15L21 11',
  circle:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  ellipse:'M21 12a9 5 0 1 1-18 0 9 5 0 0 1 18 0Z',
  triangle:'M12 4 21 20H3z',
  'date-and-price-range':'M4 5h16v14H4zM7 16 17 8m-5 0h5v5',
  'info-line':'m4 18 15-12M6 4v6m-3-3h6',
  'trend-angle':'M4 19h16M4 19 18 5m-8 8a9 9 0 0 1 3 6'
};
export const toolIcon=new Map<DrawingKind,string>([
  ...primary.map(({kind,path}):[DrawingKind,string]=>[kind,path]),
  ...Object.entries(icons)
] as [DrawingKind,string][]);
