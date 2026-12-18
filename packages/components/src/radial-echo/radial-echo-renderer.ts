import { radialEchoFragment, radialEchoVertex } from './radial-echo-shaders';

export type RadialEchoTuning = {
  darkColor: string;
  blueColor: string;
  pinkColor: string;
  redColor: string;
  wineColor: string;
  blueStop: number;
  pinkStop: number;
  redStop: number;
  wineStop: number;
  flow: number;
  motionSmoothness: number;
  colorPhase: number;
  phase: number;
  speed: number;
  ringScale: number;
  ringRotation: number;
  radius: number;
  zoom: number;
  centerX: number;
  centerY: number;
  repeatX: number;
  repeatY: number;
  gradientX: number;
  gradientY: number;
  gradientRadius: number;
  gradientCurve: number;
  colorBalance: number;
  blur: number;
  blurCenterX: number;
  blurCenterY: number;
  grain: number;
  grainSize: number;
  seed: number;
  paused: boolean;
  maxFps: number;
  resolutionScale: number;
  maxDpr: number;
  maxPixels: number;
  blurSamples: number;
};

export type RadialEchoFlowPose = Pick<
  RadialEchoTuning,
  | 'centerX'
  | 'centerY'
  | 'repeatX'
  | 'repeatY'
  | 'radius'
  | 'ringScale'
  | 'ringRotation'
  | 'gradientX'
  | 'gradientY'
  | 'gradientRadius'
  | 'colorPhase'
>;
export type RadialEchoFlowFrame = Readonly<RadialEchoFlowPose & { progress: number }>;
export type RadialEchoFlowStep = Readonly<{ progress: number; poseProgress: number }>;

// These procedural poses are independent of viewport resolution. Progress is
// normalized time within the cycle; colorPhase stays unwrapped.
// Compact procedural keyframes preserve composition and cadence.
export const radialEchoFlowBaseline: Readonly<RadialEchoFlowPose> = {
  centerX: 1.4901204661780536,
  centerY: 0.19931468423334708,
  repeatX: -0.04518150335207568,
  repeatY: -0.04958276285454469,
  radius: 0.5981750758786503,
  ringScale: 1.2006097112381482,
  ringRotation: 11.029836198780126,
  gradientX: 0.22723454981757135,
  gradientY: 0.6798367313156642,
  gradientRadius: 1.8120380388846535,
  colorPhase: 0.231011550892822,
};

export const radialEchoFlowFrames: readonly RadialEchoFlowFrame[] = [
  {
    progress: 0.0,
    centerX: 1.4901204661780536,
    centerY: 0.19931468423334708,
    repeatX: -0.04518150335207568,
    repeatY: -0.04958276285454469,
    radius: 0.5981750758786503,
    ringScale: 1.2006097112381482,
    ringRotation: 11.029836198780126,
    gradientX: 0.22723454981757135,
    gradientY: 0.6798367313156642,
    gradientRadius: 1.8120380388846535,
    colorPhase: 0.231011550892822,
  },
  {
    progress: 0.025,
    centerX: 1.4991865059946539,
    centerY: 0.20466868172974928,
    repeatX: -0.0403437442890009,
    repeatY: -0.04200539610768246,
    radius: 0.60006473914083,
    ringScale: 1.198707632759989,
    ringRotation: 11.039290518550992,
    gradientX: 0.21682202966588204,
    gradientY: 0.6753864678876733,
    gradientRadius: 1.788028503902719,
    colorPhase: 0.2472803245084898,
  },
  {
    progress: 0.05,
    centerX: 1.522934355335495,
    centerY: 0.22012258114597233,
    repeatX: -0.023017585455984195,
    repeatY: -0.030160225696162737,
    radius: 0.6050365837861759,
    ringScale: 1.1997845733524068,
    ringRotation: 10.853276439150305,
    gradientX: 0.2172892137319808,
    gradientY: 0.6399599918447393,
    gradientRadius: 1.6338609914930549,
    colorPhase: 0.3243355743308274,
  },
  {
    progress: 0.07500000000000001,
    centerX: 1.5537940461415698,
    centerY: 0.22666719022738074,
    repeatX: -0.009138478435754204,
    repeatY: -0.022809034606819725,
    radius: 0.621947761708585,
    ringScale: 1.1983489726801952,
    ringRotation: 10.466110989753204,
    gradientX: 0.1804949461079188,
    gradientY: 0.6510142777433968,
    gradientRadius: 1.587107411163002,
    colorPhase: 0.3473076558529484,
  },
  {
    progress: 0.1,
    centerX: 1.5756836036317163,
    centerY: 0.24654396052994487,
    repeatX: 0.0024697577024549444,
    repeatY: -0.0036364490302239864,
    radius: 0.6208366201190639,
    ringScale: 1.1951584063396183,
    ringRotation: 10.743348705691815,
    gradientX: 0.14518882700528973,
    gradientY: 0.662230618971539,
    gradientRadius: 1.6364196898876766,
    colorPhase: 0.3473101165186432,
  },
  {
    progress: 0.125,
    centerX: 1.5891017515316412,
    centerY: 0.2513319194944289,
    repeatX: 0.008482785646402688,
    repeatY: 0.005228967935155135,
    radius: 0.6246209854379012,
    ringScale: 1.1937593205590078,
    ringRotation: 10.801324537338136,
    gradientX: 0.13046776227831594,
    gradientY: 0.6734152516866928,
    gradientRadius: 1.6662851038972866,
    colorPhase: 0.34731908490360786,
  },
  {
    progress: 0.1375,
    centerX: 1.5776290532244017,
    centerY: 0.25980294604377346,
    repeatX: 0.016066427526049455,
    repeatY: 0.004375201629805901,
    radius: 0.6142860940170243,
    ringScale: 1.1983508309281259,
    ringRotation: 10.78751764725293,
    gradientX: 0.13009511855596806,
    gradientY: 0.6775458213404156,
    gradientRadius: 1.6837534101984573,
    colorPhase: 0.3473715874239338,
  },
  {
    progress: 0.15000000000000002,
    centerX: 1.5865240278982262,
    centerY: 0.27825612980345327,
    repeatX: 0.019879638153265544,
    repeatY: 0.01774139837741021,
    radius: 0.6024784494426619,
    ringScale: 1.1970236588607273,
    ringRotation: 11.03438704366965,
    gradientX: 0.11600613058720544,
    gradientY: 0.6868727268116903,
    gradientRadius: 1.7613502622010724,
    colorPhase: 0.3476108406417717,
  },
  {
    progress: 0.17500000000000002,
    centerX: 1.591696565300386,
    centerY: 0.29183426021180786,
    repeatX: 0.023720685734616078,
    repeatY: 0.021000460881505718,
    radius: 0.5983328637367866,
    ringScale: 1.1971953286873829,
    ringRotation: 10.997769468366627,
    gradientX: 0.11071179326571942,
    gradientY: 0.6843456160106512,
    gradientRadius: 1.7649744570145,
    colorPhase: 0.36087273462769,
  },
  {
    progress: 0.2,
    centerX: 1.608580644414322,
    centerY: 0.30483937099624164,
    repeatX: 0.04966507783573383,
    repeatY: 0.03030666239903734,
    radius: 0.607473005673366,
    ringScale: 1.2010049978259802,
    ringRotation: 10.62679215101539,
    gradientX: 0.11933006318835554,
    gradientY: 0.6697392852576949,
    gradientRadius: 1.6378160401181678,
    colorPhase: 0.4394657353437791,
  },
  {
    progress: 0.225,
    centerX: 1.644139928144733,
    centerY: 0.30984539502049824,
    repeatX: 0.05838914684678701,
    repeatY: 0.033942344931633485,
    radius: 0.6340908283774129,
    ringScale: 1.1971684130703286,
    ringRotation: 10.289393770780762,
    gradientX: 0.1264602120322667,
    gradientY: 0.6644535174204111,
    gradientRadius: 1.546394654167888,
    colorPhase: 0.5005699623886951,
  },
  {
    progress: 0.23750000000000002,
    centerX: 1.6418818771998862,
    centerY: 0.3030655719894569,
    repeatX: 0.07442862445498359,
    repeatY: 0.04012685790489896,
    radius: 0.641754520478305,
    ringScale: 1.2000575632552721,
    ringRotation: 10.05771271010067,
    gradientX: 0.18641758671073735,
    gradientY: 0.6597650097804636,
    gradientRadius: 1.4559569206332872,
    colorPhase: 0.5853763743374808,
  },
  {
    progress: 0.25,
    centerX: 1.6667694419163879,
    centerY: 0.2952748470650753,
    repeatX: 0.07052358444707668,
    repeatY: 0.051152192234278845,
    radius: 0.6508771977787287,
    ringScale: 1.1947119572097546,
    ringRotation: 10.33461583098507,
    gradientX: 0.23361811890632256,
    gradientY: 0.655076101650574,
    gradientRadius: 1.4426209928343083,
    colorPhase: 0.639119408845189,
  },
  {
    progress: 0.275,
    centerX: 1.6750990523164158,
    centerY: 0.28925657198210547,
    repeatX: 0.07233849715488473,
    repeatY: 0.05796664757462106,
    radius: 0.6564045062852192,
    ringScale: 1.1933537169611945,
    ringRotation: 10.43680137176138,
    gradientX: 0.24856105853812077,
    gradientY: 0.658128952187083,
    gradientRadius: 1.4288180664215393,
    colorPhase: 0.6685352851842338,
  },
  {
    progress: 0.30000000000000004,
    centerX: 1.697363448283964,
    centerY: 0.29643772921932227,
    repeatX: 0.06836684593379018,
    repeatY: 0.057951105574471105,
    radius: 0.6630253304621424,
    ringScale: 1.1908901386349222,
    ringRotation: 10.437931630503252,
    gradientX: 0.2744189112902828,
    gradientY: 0.6660024942397254,
    gradientRadius: 1.413891492075008,
    colorPhase: 0.7223345752029942,
  },
  {
    progress: 0.325,
    centerX: 1.6946777977812193,
    centerY: 0.30000098284316556,
    repeatX: 0.06906960329931952,
    repeatY: 0.05660658836104187,
    radius: 0.6607604722950551,
    ringScale: 1.1915292428657245,
    ringRotation: 10.433480204621262,
    gradientX: 0.26841882112218574,
    gradientY: 0.6660051379461935,
    gradientRadius: 1.395895887663287,
    colorPhase: 0.7484384566355444,
  },
  {
    progress: 0.35000000000000003,
    centerX: 1.6518262940897441,
    centerY: 0.3189732307875123,
    repeatX: 0.06982052290886673,
    repeatY: 0.0503993137452914,
    radius: 0.6289884061093297,
    ringScale: 1.1969429584360542,
    ringRotation: 10.555327576974772,
    gradientX: 0.2528981081967681,
    gradientY: 0.6619795561252934,
    gradientRadius: 1.4369776707773718,
    colorPhase: 0.7485515560937913,
  },
  {
    progress: 0.375,
    centerX: 1.6522326438768375,
    centerY: 0.3239281386043315,
    repeatX: 0.06354164012975047,
    repeatY: 0.04077814831202403,
    radius: 0.6324058498419036,
    ringScale: 1.196127989525776,
    ringRotation: 10.424323672869424,
    gradientX: 0.1930633900690916,
    gradientY: 0.6561393727319144,
    gradientRadius: 1.4249546882461326,
    colorPhase: 0.7485715917667296,
  },
  {
    progress: 0.3875,
    centerX: 1.6681158351437377,
    centerY: 0.31159237421454283,
    repeatX: 0.0677425856740932,
    repeatY: 0.041671239589909155,
    radius: 0.652724852254284,
    ringScale: 1.194727037327848,
    ringRotation: 10.161351374418345,
    gradientX: 0.15787290847185026,
    gradientY: 0.6652595380501312,
    gradientRadius: 1.4052474184195094,
    colorPhase: 0.7486211794196541,
  },
  {
    progress: 0.4,
    centerX: 1.6830145250229935,
    centerY: 0.3093018107666673,
    repeatX: 0.06236499397965699,
    repeatY: 0.031972687764128656,
    radius: 0.6702919032199438,
    ringScale: 1.1928030028668433,
    ringRotation: 9.893249911017278,
    gradientX: 0.09135790585110298,
    gradientY: 0.6678763702742316,
    gradientRadius: 1.3687231953525425,
    colorPhase: 0.7487543699461368,
  },
  {
    progress: 0.42500000000000004,
    centerX: 1.643406779421082,
    centerY: 0.3094484495011116,
    repeatX: 0.05361726076152217,
    repeatY: 0.024659477819030155,
    radius: 0.6397402455391051,
    ringScale: 1.197854288303108,
    ringRotation: 10.042075715109743,
    gradientX: 0.10711100383561631,
    gradientY: 0.6928163755025748,
    gradientRadius: 1.4670913583836007,
    colorPhase: 0.7489312340420804,
  },
  {
    progress: 1.0,
    centerX: 1.4901204661780536,
    centerY: 0.19931468423334708,
    repeatX: -0.04518150335207568,
    repeatY: -0.04958276285454469,
    radius: 0.5981750758786503,
    ringScale: 1.2006097112381482,
    ringRotation: 11.029836198780126,
    gradientX: 0.22723454981757135,
    gradientY: 0.6798367313156642,
    gradientRadius: 1.8120380388846535,
    colorPhase: 1.231011550892822,
  },
];

// Optional cadence mapping holds the corresponding procedural poses. The
// default smooth motion uses a constant palette clock and gentle harmonic flow.
// The sentinel maps its progress to itself, leaving the closing segment free.
export const radialEchoFlowSteps: readonly RadialEchoFlowStep[] = [
  {
    progress: 0.0,
    poseProgress: 0.0,
  },
  {
    progress: 0.0125,
    poseProgress: 0.010784428426335502,
  },
  {
    progress: 0.020833333333333332,
    poseProgress: 0.0259809255579722,
  },
  {
    progress: 0.03333333333333333,
    poseProgress: 0.03360367209527919,
  },
  {
    progress: 0.0375,
    poseProgress: 0.03370518815905138,
  },
  {
    progress: 0.041666666666666664,
    poseProgress: 0.04637747940641513,
  },
  {
    progress: 0.05,
    poseProgress: 0.050083962659882686,
  },
  {
    progress: 0.0625,
    poseProgress: 0.062426746939534726,
  },
  {
    progress: 0.07083333333333333,
    poseProgress: 0.074796054633706,
  },
  {
    progress: 0.08333333333333333,
    poseProgress: 0.0819413416933002,
  },
  {
    progress: 0.09166666666666666,
    poseProgress: 0.0926168834019296,
  },
  {
    progress: 0.1,
    poseProgress: 0.09991250253677249,
  },
  {
    progress: 0.1125,
    poseProgress: 0.10755563604884634,
  },
  {
    progress: 0.12083333333333333,
    poseProgress: 0.12555494629361372,
  },
  {
    progress: 0.12916666666666668,
    poseProgress: 0.13528528078068588,
  },
  {
    progress: 0.14166666666666666,
    poseProgress: 0.14590508329437685,
  },
  {
    progress: 0.15,
    poseProgress: 0.15016389010241496,
  },
  {
    progress: 0.1625,
    poseProgress: 0.15890340879411932,
  },
  {
    progress: 0.17083333333333334,
    poseProgress: 0.1748286308587093,
  },
  {
    progress: 0.17916666666666667,
    poseProgress: 0.18385499029537913,
  },
  {
    progress: 0.19166666666666668,
    poseProgress: 0.19536013503332872,
  },
  {
    progress: 0.2,
    poseProgress: 0.200153647535982,
  },
  {
    progress: 0.2125,
    poseProgress: 0.2112508894542557,
  },
  {
    progress: 0.22083333333333333,
    poseProgress: 0.2245880714556862,
  },
  {
    progress: 0.22916666666666666,
    poseProgress: 0.23719580130377851,
  },
  {
    progress: 0.24166666666666667,
    poseProgress: 0.24513091635776393,
  },
  {
    progress: 0.25,
    poseProgress: 0.2501915082724002,
  },
  {
    progress: 0.2625,
    poseProgress: 0.2588880594325803,
  },
  {
    progress: 0.2708333333333333,
    poseProgress: 0.2752766579718374,
  },
  {
    progress: 0.2791666666666667,
    poseProgress: 0.2837171497951662,
  },
  {
    progress: 0.2833333333333333,
    poseProgress: 0.2837199258568833,
  },
  {
    progress: 0.2916666666666667,
    poseProgress: 0.29191028211078446,
  },
  {
    progress: 0.3,
    poseProgress: 0.30062174843504885,
  },
  {
    progress: 0.3125,
    poseProgress: 0.3190705328885504,
  },
  {
    progress: 0.32083333333333336,
    poseProgress: 0.3254677710114604,
  },
  {
    progress: 0.32916666666666666,
    poseProgress: 0.3345846908840196,
  },
  {
    progress: 0.3416666666666667,
    poseProgress: 0.3502763825193039,
  },
  {
    progress: 0.3541666666666667,
    poseProgress: 0.36006243834480695,
  },
  {
    progress: 0.3625,
    poseProgress: 0.36503043177556777,
  },
  {
    progress: 0.37083333333333335,
    poseProgress: 0.3755677750274451,
  },
  {
    progress: 0.37916666666666665,
    poseProgress: 0.3877364387442385,
  },
  {
    progress: 0.39166666666666666,
    poseProgress: 0.40010921422847384,
  },
  {
    progress: 0.4041666666666667,
    poseProgress: 0.4095507983754629,
  },
  {
    progress: 0.4125,
    poseProgress: 0.414850278995824,
  },
  {
    progress: 0.42083333333333334,
    poseProgress: 0.425,
  },
  {
    progress: 0.425,
    poseProgress: 0.425,
  },
];

const flowFields = [
  'centerX',
  'centerY',
  'repeatX',
  'repeatY',
  'radius',
  'ringScale',
  'ringRotation',
  'gradientX',
  'gradientY',
  'gradientRadius',
  'colorPhase',
] as const;
const flowFieldCount = flowFields.length;
const flowFrameCount =
  radialEchoFlowFrames.length -
  (radialEchoFlowFrames[radialEchoFlowFrames.length - 1].progress === 1 ? 1 : 0);
const flowTimes = new Float64Array(flowFrameCount + 1);
const flowValues = new Float64Array((flowFrameCount + 1) * flowFieldCount);
const flowClosingTangents = new Float64Array(flowFieldCount * 2);
for (let frame = 0; frame <= flowFrameCount; frame++) {
  const pose = radialEchoFlowFrames[frame] ?? radialEchoFlowFrames[0];
  flowTimes[frame] = frame === flowFrameCount ? 1 : pose.progress;
  for (let field = 0; field < flowFieldCount; field++) {
    const key = flowFields[field];
    let value = pose[key];
    if (!radialEchoFlowFrames[frame] && key === 'colorPhase') value += 1;
    flowValues[frame * flowFieldCount + field] =
      key === 'radius' || key === 'gradientRadius' ? Math.log(value) : value;
  }
}

if (flowFrameCount > 1) {
  const last = flowFrameCount - 1;
  const before = last - 1;
  for (let field = 0; field < flowFieldCount; field++) {
    flowClosingTangents[field] =
      (flowValues[last * flowFieldCount + field] - flowValues[before * flowFieldCount + field]) /
      (flowTimes[last] - flowTimes[before]);
    flowClosingTangents[flowFieldCount + field] =
      (flowValues[flowFieldCount + field] - flowValues[field]) / (flowTimes[1] - flowTimes[0]);
  }
}

// The smooth path uses one gentle harmonic for the geometry and a linear
// palette clock. Interpolating the keyframed poses retains their stops,
// reversals and bursts of speed, even when every derivative is continuous.
// Each [sine, cosine] offset is anchored at progress zero; the position and all
// derivatives match at wrap. Radius changes are applied in log space.
const smoothFlowOffsets = new Float64Array([
  0.12,
  0.04, // center X
  0.045,
  -0.02, // center Y
  0.018,
  0.008, // repeat X
  -0.012,
  0.008, // repeat Y
  -0.04,
  0.08, // log radius
  0.008,
  0.003, // ring scale
  2,
  -0.7, // ring rotation
  -0.05,
  0.02, // gradient X
  0.025,
  0.012, // gradient Y
  -0.1,
  0.04, // log gradient radius
]);

function remapFlow(progress: number) {
  const count = radialEchoFlowSteps.length;
  if (
    count < 2 ||
    progress < radialEchoFlowSteps[0].progress ||
    progress >= radialEchoFlowSteps[count - 1].progress
  )
    return progress;
  let first = 0;
  // Modulo normalization can move an exact event by one floating-point ulp.
  while (first + 1 < count - 1 && progress + 1e-10 >= radialEchoFlowSteps[first + 1].progress)
    first++;
  const step = radialEchoFlowSteps[first];
  return step.poseProgress;
}

function sampleKeyframeFlow(progress: number, target: Float64Array) {
  let first = 0;
  while (first + 1 < flowFrameCount && progress >= flowTimes[first + 1]) first++;
  const amount = (progress - flowTimes[first]) / (flowTimes[first + 1] - flowTimes[first]);
  const start = first * flowFieldCount;
  const closing = first === flowFrameCount - 1 && flowFrameCount > 1;
  const duration = flowTimes[first + 1] - flowTimes[first];
  const squared = amount * amount;
  const cubed = squared * amount;
  for (let field = 0; field < flowFieldCount; field++) {
    const a = flowValues[start + field];
    const b = flowValues[start + flowFieldCount + field];
    const value = closing
      ? (2 * cubed - 3 * squared + 1) * a +
        (cubed - 2 * squared + amount) * duration * flowClosingTangents[field] +
        (-2 * cubed + 3 * squared) * b +
        (cubed - squared) * duration * flowClosingTangents[flowFieldCount + field]
      : a + (b - a) * amount;
    if (field === 4)
      target[field] = closing ? Math.max(0.01, Math.min(4, Math.exp(value))) : Math.exp(value);
    else if (field === 9)
      target[field] = closing ? Math.max(0.05, Math.min(6, Math.exp(value))) : Math.exp(value);
    else if (field === 5) target[field] = closing ? Math.max(1.01, value) : value;
    else target[field] = value;
  }
}

function sampleSmoothFlow(progress: number, target: Float64Array) {
  const angle = progress * Math.PI * 2;
  const sine = Math.sin(angle);
  const cosineOffset = 1 - Math.cos(angle);
  for (let field = 0; field < flowFieldCount - 1; field++) {
    const baseline = radialEchoFlowBaseline[flowFields[field]];
    const offset =
      smoothFlowOffsets[field * 2] * sine + smoothFlowOffsets[field * 2 + 1] * cosineOffset;
    target[field] = field === 4 || field === 9 ? baseline * Math.exp(offset) : baseline + offset;
  }
  target[10] = radialEchoFlowBaseline.colorPhase + progress;
}

function sampleFlow(
  progress: number,
  smoothness: number,
  target: Float64Array,
  smoothTarget: Float64Array,
) {
  if (smoothness === 1) {
    sampleSmoothFlow(progress, target);
    return;
  }
  sampleKeyframeFlow(remapFlow(progress), target);
  if (smoothness === 0) return;
  sampleSmoothFlow(progress, smoothTarget);
  for (let field = 0; field < flowFieldCount; field++) {
    target[field] =
      field === 4 || field === 9
        ? Math.exp(
            Math.log(target[field]) * (1 - smoothness) + Math.log(smoothTarget[field]) * smoothness,
          )
        : target[field] + (smoothTarget[field] - target[field]) * smoothness;
  }
}

const originalColors: RadialEchoColors = {
  darkColor: '#000105',
  blueColor: '#1c59d3',
  pinkColor: '#f5a1e8',
  redColor: '#fb3f3f',
  wineColor: '#cc1d43',
};

const auroraColors: RadialEchoColors = {
  darkColor: '#041912',
  blueColor: '#13a67f',
  pinkColor: '#9dfadb',
  redColor: '#5ed5ff',
  wineColor: '#524cd5',
};

const sorbetColors: RadialEchoColors = {
  darkColor: '#5020aa',
  blueColor: '#ee4b9a',
  pinkColor: '#ff471a',
  redColor: '#ffcf78',
  wineColor: '#fbe0fd',
};

export const radialEchoDefaults: RadialEchoTuning = {
  ...sorbetColors,
  blueStop: 0.182906,
  pinkStop: 0.407362,
  redStop: 0.6086878,
  wineStop: 0.78031933,
  flow: 1,
  motionSmoothness: 1,
  colorPhase: 0.23101155,
  phase: 0,
  speed: 0.035,
  ringScale: 1.1,
  ringRotation: 3,
  radius: 0.59817508,
  zoom: 1,
  centerX: 1.49012047,
  centerY: 0.1,
  repeatX: -0.0451815,
  repeatY: -0.04958276,
  gradientX: 0.22723455,
  gradientY: 0.67983673,
  gradientRadius: 1.81203804,
  gradientCurve: 0.80607792,
  colorBalance: 0.6,
  blur: 0.04,
  blurCenterX: 0.5,
  blurCenterY: 0.45,
  grain: 0,
  grainSize: 1,
  seed: 1,
  paused: false,
  maxFps: 120,
  resolutionScale: 0.8,
  maxDpr: 1.5,
  maxPixels: 1080000,
  blurSamples: 25,
};

export type RadialEchoColors = Pick<
  RadialEchoTuning,
  'darkColor' | 'blueColor' | 'pinkColor' | 'redColor' | 'wineColor'
>;

export type RadialEchoComposition = Pick<
  RadialEchoTuning,
  | 'radius'
  | 'zoom'
  | 'ringScale'
  | 'ringRotation'
  | 'repeatX'
  | 'repeatY'
  | 'centerX'
  | 'centerY'
  | 'gradientX'
  | 'gradientY'
  | 'gradientRadius'
  | 'gradientCurve'
  | 'blueStop'
  | 'pinkStop'
  | 'redStop'
  | 'wineStop'
  | 'colorBalance'
>;

const defaultComposition: RadialEchoComposition = {
  radius: radialEchoDefaults.radius,
  zoom: radialEchoDefaults.zoom,
  ringScale: radialEchoDefaults.ringScale,
  ringRotation: radialEchoDefaults.ringRotation,
  repeatX: radialEchoDefaults.repeatX,
  repeatY: radialEchoDefaults.repeatY,
  centerX: radialEchoDefaults.centerX,
  centerY: radialEchoDefaults.centerY,
  gradientX: radialEchoDefaults.gradientX,
  gradientY: radialEchoDefaults.gradientY,
  gradientRadius: radialEchoDefaults.gradientRadius,
  gradientCurve: radialEchoDefaults.gradientCurve,
  blueStop: radialEchoDefaults.blueStop,
  pinkStop: radialEchoDefaults.pinkStop,
  redStop: radialEchoDefaults.redStop,
  wineStop: radialEchoDefaults.wineStop,
  colorBalance: radialEchoDefaults.colorBalance,
};

export const radialEchoColorPresets = {
  sorbet: { ...sorbetColors },
  prism: {
    darkColor: '#2736ed',
    blueColor: '#ae68ff',
    pinkColor: '#00e6d0',
    redColor: '#dffe55',
    wineColor: '#fcf4df',
  },
  tidal: {
    darkColor: '#0d1c79',
    blueColor: '#165aff',
    pinkColor: '#38e3ff',
    redColor: '#aeffe1',
    wineColor: '#dcd5ff',
  },
  guava: {
    darkColor: '#401054',
    blueColor: '#ac2089',
    pinkColor: '#fc4786',
    redColor: '#ff956d',
    wineColor: '#fff1ba',
  },
  neon: { ...originalColors },
  ember: {
    ...originalColors,
    blueColor: '#8b163e',
    pinkColor: '#ffd19c',
    redColor: '#ff742e',
    wineColor: '#601827',
  },
  cobalt: {
    ...originalColors,
    blueColor: '#284df1',
    pinkColor: '#abd1ff',
    redColor: '#657bdf',
    wineColor: '#132a5d',
  },
  aurora: { ...auroraColors },
  sunset: {
    ...originalColors,
    darkColor: '#130e2b',
    blueColor: '#5d3daf',
    pinkColor: '#ffb785',
    redColor: '#f4565d',
    wineColor: '#a2225f',
  },
  lagoon: {
    ...originalColors,
    darkColor: '#041c24',
    blueColor: '#037f8b',
    pinkColor: '#8ce6df',
    redColor: '#34a7cb',
    wineColor: '#144b81',
  },
  amethyst: {
    ...originalColors,
    darkColor: '#170d29',
    blueColor: '#6940af',
    pinkColor: '#ead5ff',
    redColor: '#be79ed',
    wineColor: '#642c8f',
  },
  solar: {
    ...originalColors,
    darkColor: '#231409',
    blueColor: '#b66516',
    pinkColor: '#ffe0a0',
    redColor: '#ffad3e',
    wineColor: '#794024',
  },
  rose: {
    ...originalColors,
    darkColor: '#301122',
    blueColor: '#bc6096',
    pinkColor: '#ffe2ef',
    redColor: '#f494a8',
    wineColor: '#864668',
  },
  glacier: {
    ...originalColors,
    darkColor: '#020f23',
    blueColor: '#235fbd',
    pinkColor: '#caeafb',
    redColor: '#75d6e7',
    wineColor: '#43627d',
  },
  graphite: {
    ...originalColors,
    darkColor: '#08090b',
    blueColor: '#626a74',
    pinkColor: '#f1f2f4',
    redColor: '#bac0c9',
    wineColor: '#363c44',
  },
} as const satisfies Record<string, RadialEchoColors>;

// An arc cycle lasts 7.68 seconds at full speed. Play it at 72% of that rate.
const arcDuration = 7.68;
const arcMotion = {
  speed: 0.72 / arcDuration,
  phase: 0,
  colorPhase: 0,
  flow: 1,
  motionSmoothness: 0.8,
  blur: 0,
};

const fanMotion = {
  speed: radialEchoDefaults.speed,
  phase: radialEchoDefaults.phase,
  colorPhase: radialEchoDefaults.colorPhase,
  flow: radialEchoDefaults.flow,
  motionSmoothness: radialEchoDefaults.motionSmoothness,
  blur: 0,
};

export const radialEchoArcDefaults = {
  upperArcs: arcMotion,
  lowerArcs: arcMotion,
  upperFan: fanMotion,
  lowerFan: fanMotion,
} as const;

export function isRadialEchoArcPreset(value: string): value is keyof typeof radialEchoArcDefaults {
  return Object.hasOwn(radialEchoArcDefaults, value);
}

const arcs = {
  ...defaultComposition,
  radius: 0.84,
  ringScale: 1.14,
  ringRotation: 0,
  repeatX: 0.018,
  repeatY: 0,
  centerX: 0.54,
  gradientX: 0.96,
  gradientY: -0.28,
  gradientRadius: 2.2,
  gradientCurve: 1,
  blueStop: 0.18,
  pinkStop: 0.28,
  redStop: 0.53,
  wineStop: 0.73,
  colorBalance: 0,
};

const upperFan = {
  ...arcs,
  centerX: -0.13,
  centerY: -0.58,
  radius: 0.72,
  ringScale: 1.2,
  repeatX: 0.045,
  gradientX: 0.84,
  gradientY: -0.12,
  gradientRadius: 1.85,
} as const;

export const radialEchoCompositionPresets = {
  original: {
    ...defaultComposition,
  },
  upperArcs: { ...arcs, centerY: -0.78 },
  lowerArcs: { ...arcs, centerY: 1.78 },
  mirror: {
    ...defaultComposition,
    centerX: 1 - defaultComposition.centerX,
    repeatX: -defaultComposition.repeatX,
    gradientX: -defaultComposition.gradientX,
    ringRotation: -defaultComposition.ringRotation,
  },
  upperFan,
  lowerFan: {
    ...upperFan,
    centerX: 1 - upperFan.centerX,
    centerY: 1 - upperFan.centerY,
    repeatX: -upperFan.repeatX,
  },
} as const satisfies Record<string, RadialEchoComposition>;

// Backward-compatible palette alias. Composition has its own presets.
export const radialEchoPresets = radialEchoColorPresets;

const ranges: Partial<Record<keyof RadialEchoTuning, [number, number]>> = {
  flow: [0, 2],
  motionSmoothness: [0, 1],
  speed: [-2, 2],
  ringScale: [1.01, 2],
  ringRotation: [-90, 90],
  radius: [0.01, 4],
  zoom: [0.1, 8],
  centerX: [-3, 4],
  centerY: [-3, 4],
  repeatX: [-1.5, 1.5],
  repeatY: [-1.5, 1.5],
  gradientX: [-2, 2],
  gradientY: [-2, 2],
  gradientRadius: [0.05, 6],
  gradientCurve: [0.3, 3],
  colorBalance: [-1, 1],
  blur: [0, 1],
  blurCenterX: [-2, 3],
  blurCenterY: [-2, 3],
  grain: [0, 0.2],
  grainSize: [0.5, 4],
  seed: [0, 65535],
  maxFps: [1, 120],
  resolutionScale: [0.1, 1],
  maxDpr: [0.5, 2],
  maxPixels: [16000, 2073600],
  blurSamples: [8, 64],
};

export type RadialEchoMotionPreset = 'default' | 'sweep';

export function radialEchoMotionFor(
  layout: keyof typeof radialEchoCompositionPresets,
): RadialEchoMotionPreset {
  return layout === 'mirror' || layout === 'upperFan' || layout === 'lowerFan'
    ? 'sweep'
    : 'default';
}

type RenderSettings = RadialEchoTuning & {
  motionPreset?: RadialEchoMotionPreset;
  compositionPreset?: keyof typeof radialEchoCompositionPresets;
};

export function normalizeRadialEcho(input: RenderSettings): RenderSettings {
  const result = { ...radialEchoDefaults, ...input };
  for (const name of ['darkColor', 'blueColor', 'pinkColor', 'redColor', 'wineColor'] as const) {
    if (typeof result[name] !== 'string' || !result[name].trim())
      result[name] = radialEchoDefaults[name];
  }
  for (const [key, limits] of Object.entries(ranges)) {
    const name = key as keyof RadialEchoTuning;
    const value = Number(result[name]);
    Object.assign(result, {
      [key]: Number.isFinite(value)
        ? Math.max(limits[0], Math.min(limits[1], value))
        : radialEchoDefaults[name],
    });
  }
  const clampStop = (value: number, min: number, max: number, fallback: number) =>
    Math.min(max, Math.max(min, Number.isFinite(value) ? value : fallback));
  result.blueStop = clampStop(result.blueStop, 0.005, 0.98, radialEchoDefaults.blueStop);
  result.pinkStop = clampStop(
    result.pinkStop,
    result.blueStop + 0.005,
    0.985,
    radialEchoDefaults.pinkStop,
  );
  result.redStop = clampStop(
    result.redStop,
    result.pinkStop + 0.005,
    0.99,
    radialEchoDefaults.redStop,
  );
  result.wineStop = clampStop(
    result.wineStop,
    result.redStop + 0.005,
    0.995,
    radialEchoDefaults.wineStop,
  );
  result.phase = Number.isFinite(input.phase)
    ? ((input.phase % 1) + 1) % 1
    : radialEchoDefaults.phase;
  result.colorPhase = Number.isFinite(input.colorPhase)
    ? ((input.colorPhase % 1) + 1) % 1
    : radialEchoDefaults.colorPhase;
  result.paused = input.paused === true;
  result.blurSamples = Math.round(result.blurSamples);
  return result;
}

// Palette channels are finite and nonnegative. Round through float32 first to
// preserve the previous FLOAT upload's values, then round to binary16, ties to
// even. One shared scratch view keeps palette rebuilds allocation-free.
const halfFloatScratch = new Float32Array(1);
const halfFloatBits = new Uint32Array(halfFloatScratch.buffer);
function positiveFloatToHalf(value: number): number {
  halfFloatScratch[0] = value;
  const bits = halfFloatBits[0];
  const exponent = (bits >>> 23) & 255;
  const mantissa = bits & 0x7fffff;
  if (exponent < 102) return 0;
  if (exponent < 113) {
    const significand = 0x800000 | mantissa;
    const shift = 126 - exponent;
    const rounded = significand >>> shift;
    const remainder = significand & ((1 << shift) - 1);
    const halfway = 1 << (shift - 1);
    return rounded + Number(remainder > halfway || (remainder === halfway && (rounded & 1) !== 0));
  }
  const rounded = ((exponent - 112) << 10) | (mantissa >>> 13);
  const remainder = mantissa & 0x1fff;
  return rounded + Number(remainder > 0x1000 || (remainder === 0x1000 && (rounded & 1) !== 0));
}

const uniformNames = [
  'uSize',
  'uSpan',
  'uCenter',
  'uRepeat',
  'uGradient',
  'uBlurCenter',
  'uRadius',
  'uRingLog',
  'uRotation',
  'uGradientRadius',
  'uGradientCurve',
  'uPhase',
  'uArc',
  'uMirrorFan',
  'uAlignment',
  'uBalance',
  'uBlur',
  'uBlurSamples',
  'uGrain',
  'uGrainSize',
  'uSeed',
  'uDark',
  'uBlue',
  'uPink',
  'uRed',
  'uWine',
  'uStops',
  'uPaletteLut',
  'uPaletteSize',
] as const;
const colorNames = ['darkColor', 'blueColor', 'pinkColor', 'redColor', 'wineColor'] as const;
const colorUniformNames = ['uDark', 'uBlue', 'uPink', 'uRed', 'uWine'] as const;
const hexColor = /^#(?:[\da-f]{3}|[\da-f]{6})$/i;
const staticTuningNames = [
  'blueStop',
  'pinkStop',
  'redStop',
  'wineStop',
  'gradientCurve',
  'colorBalance',
  'blur',
  'blurCenterX',
  'blurCenterY',
  'grain',
  'grainSize',
  'seed',
  'blurSamples',
] as const;
const geometryTuningNames = [
  'compositionPreset',
  'motionPreset',
  'flow',
  'motionSmoothness',
  'ringScale',
  'ringRotation',
  'radius',
  'zoom',
  'centerX',
  'centerY',
  'repeatX',
  'repeatY',
  'gradientX',
  'gradientY',
  'gradientRadius',
] as const;
const layoutTuningNames = ['maxDpr', 'resolutionScale', 'maxPixels'] as const;
const paletteTuningNames = ['blueStop', 'pinkStop', 'redStop', 'wineStop', 'colorBalance'] as const;

export function createRadialEchoRenderer(canvas: HTMLCanvasElement, initial: RenderSettings) {
  const host = canvas.parentElement;
  const doc = canvas.ownerDocument;
  const win = doc.defaultView;
  if (!host || !win) return null;
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  let tuning = normalizeRadialEcho(initial);
  let program: WebGLProgram | null = null;
  let paletteTexture: WebGLTexture | null = null;
  let paletteSize = 0;
  let palettePixels: Uint16Array | null = null;
  let paletteDirty = true;
  let uniforms = {} as Record<(typeof uniformNames)[number], WebGLUniformLocation | null>;
  let disposed = false,
    lost = false,
    inView = true;
  let frame = 0,
    timer = 0,
    offset = 0;
  let lastTick: number | null = null;
  let nextDraw = -Infinity;
  let dirty = true,
    uniformsDirty = true,
    geometryDirty = true,
    colorsDirty = true,
    ready = false;
  let imperativePaused: boolean | null = null;
  let cssWidth = 1,
    cssHeight = 1;
  let spanX = 1,
    spanY = 1;
  let maxBufferSize = 4096;
  const flowPose = new Float64Array(flowFieldCount);
  const flowSmoothPose = new Float64Array(flowFieldCount);
  const motion = win.matchMedia('(prefers-reduced-motion: reduce)');
  let probe: HTMLSpanElement | null = null;
  let colorContext: CanvasRenderingContext2D | null | undefined;
  const colors = new Float32Array(colorNames.length * 3);
  const colorBytes = new Uint8Array(colorNames.length * 3);
  const resolvedColors = new Array<string>(colorNames.length).fill('');

  const moving = () =>
    !(imperativePaused ?? tuning.paused) && !motion.matches && tuning.speed !== 0;
  const visible = () =>
    !disposed &&
    !lost &&
    !gl.isContextLost() &&
    inView &&
    !doc.hidden &&
    doc.visibilityState !== 'hidden' &&
    !!program;
  function cancel(resetClock = true) {
    win!.cancelAnimationFrame(frame);
    win!.clearTimeout(timer);
    frame = timer = 0;
    if (resetClock) lastTick = null;
  }
  function request(invalidate = false) {
    if (invalidate) dirty = true;
    if (!visible() || frame || timer) return;
    frame = win!.requestAnimationFrame(render);
  }
  function wake() {
    timer = 0;
    request();
  }
  function pace() {
    if (!visible() || !moving() || frame || timer) return;
    // Follow display vsync directly at high frame rates. A timer between these
    // frames can miss the next refresh. Lower caps sleep during the long idle
    // interval, then resume rAF early enough to meet the accumulated deadline.
    if (tuning.maxFps >= 45) {
      request();
      return;
    }
    const delay = Math.max(0, nextDraw - win!.performance.now() - 20);
    if (delay <= 1) request();
    else timer = win!.setTimeout(wake, delay);
  }
  function getColorContext() {
    if (colorContext !== undefined) return colorContext;
    probe = doc.createElement('span');
    probe.style.cssText =
      'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none';
    probe.setAttribute('aria-hidden', 'true');
    host!.appendChild(probe);
    const colorCanvas = doc.createElement('canvas');
    colorCanvas.width = colorCanvas.height = 1;
    colorContext = colorCanvas.getContext('2d', { willReadFrequently: true });
    return colorContext;
  }
  function resolveColors() {
    let changed = false;
    for (let index = 0; index < colorNames.length; index++) {
      const key = colorNames[index];
      const value = tuning[key].trim();
      let red: number, green: number, blue: number;
      if (hexColor.test(value)) {
        const packed = Number.parseInt(value.slice(1), 16);
        if (value.length === 4) {
          red = ((packed >> 8) & 15) * 17;
          green = ((packed >> 4) & 15) * 17;
          blue = (packed & 15) * 17;
        } else {
          red = (packed >> 16) & 255;
          green = (packed >> 8) & 255;
          blue = packed & 255;
        }
        // A future CSS color must resolve again after this direct RGB update.
        resolvedColors[index] = '';
      } else {
        const context = getColorContext();
        if (!context || !probe) continue;
        probe.style.color = radialEchoDefaults[key];
        probe.style.color = value;
        const resolved = win!.getComputedStyle(probe).color;
        if (resolvedColors[index] === resolved) continue;
        resolvedColors[index] = resolved;
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = resolved;
        context.fillRect(0, 0, 1, 1);
        const pixel = context.getImageData(0, 0, 1, 1).data;
        red = pixel[0];
        green = pixel[1];
        blue = pixel[2];
      }
      const offset = index * 3;
      if (
        colorBytes[offset] === red &&
        colorBytes[offset + 1] === green &&
        colorBytes[offset + 2] === blue
      )
        continue;
      colorBytes[offset] = red;
      colorBytes[offset + 1] = green;
      colorBytes[offset + 2] = blue;
      colors[offset] = red / 255;
      colors[offset + 1] = green / 255;
      colors[offset + 2] = blue / 255;
      changed = colorsDirty = paletteDirty = true;
    }
    return changed;
  }
  function initializePalette() {
    if (!uniforms.uPaletteLut) return;
    paletteSize = Math.min(4096, gl!.getParameter(gl!.MAX_TEXTURE_SIZE));
    if (!palettePixels || palettePixels.length !== paletteSize * 4)
      palettePixels = new Uint16Array(paletteSize * 4);
    paletteTexture = gl!.createTexture();
    if (!paletteTexture) throw new Error('Palette texture allocation failed');
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, paletteTexture);
    gl!.texStorage2D(gl!.TEXTURE_2D, 1, gl!.RGBA16F, paletteSize, 1);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.REPEAT);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
    paletteDirty = true;
  }
  function uploadPalette() {
    paletteDirty = false;
    if (!paletteTexture || !palettePixels) return;
    const blue = Math.fround(tuning.blueStop);
    const pink = Math.fround(tuning.pinkStop);
    const red = Math.fround(tuning.redStop);
    const wine = Math.fround(tuning.wineStop);
    const balance = Math.fround(tuning.colorBalance);
    // A broad palette and gamma >= 1 keep linear lookup error small. More
    // concentrated/custom curves use the exact analytic shader instead.
    const safe =
      balance >= 0 &&
      blue >= 0.05 &&
      pink - blue >= 0.05 &&
      red - pink >= 0.05 &&
      wine - red >= 0.05 &&
      1 - wine >= 0.05;
    gl!.uniform1f(uniforms.uPaletteSize, safe ? paletteSize : 0);
    if (!safe) return;
    const gamma = Math.fround(Math.pow(2, balance));
    for (let index = 0; index < paletteSize; index++) {
      const phase = Math.fround(Math.pow(index / paletteSize, gamma));
      let first: number, next: number, amount: number;
      if (phase < blue) {
        first = 0;
        next = 1;
        amount = phase / blue;
      } else if (phase < pink) {
        first = 1;
        next = 2;
        amount = (phase - blue) / (pink - blue);
      } else if (phase < red) {
        first = 2;
        next = 3;
        amount = (phase - pink) / (red - pink);
      } else if (phase < wine) {
        first = 3;
        next = 4;
        amount = (phase - red) / (wine - red);
      } else {
        first = 4;
        next = 0;
        amount = (phase - wine) / (1 - wine);
      }
      const offset = index * 4;
      for (let channel = 0; channel < 3; channel++) {
        const start = colors[first * 3 + channel];
        palettePixels[offset + channel] = positiveFloatToHalf(
          start + (colors[next * 3 + channel] - start) * amount,
        );
      }
      palettePixels[offset + 3] = 0;
    }
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, paletteTexture);
    gl!.texSubImage2D(
      gl!.TEXTURE_2D,
      0,
      0,
      0,
      paletteSize,
      1,
      gl!.RGBA,
      gl!.HALF_FLOAT,
      palettePixels,
    );
  }
  function measure() {
    if (disposed || lost || gl!.isContextLost()) return;
    let resized = false;
    const box = host!.getBoundingClientRect();
    const nextWidth = Math.max(1, box.width);
    const nextHeight = Math.max(1, box.height);
    if (cssWidth !== nextWidth || cssHeight !== nextHeight) resized = uniformsDirty = true;
    cssWidth = nextWidth;
    cssHeight = nextHeight;
    let scale = Math.min(win!.devicePixelRatio || 1, tuning.maxDpr) * tuning.resolutionScale;
    scale = Math.min(
      scale,
      Math.sqrt(tuning.maxPixels / (cssWidth * cssHeight)),
      maxBufferSize / Math.max(cssWidth, cssHeight),
    );
    const width = Math.max(1, Math.floor(cssWidth * scale));
    const height = Math.max(1, Math.floor(cssHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      resized = uniformsDirty = true;
    }
    if (resized || dirty) request(true);
  }
  function advanceClock(now: number) {
    if (moving() && lastTick !== null)
      offset = (offset + (Math.max(0, now - lastTick) / 1000) * tuning.speed) % 1;
    lastTick = moving() ? now : null;
  }
  function uploadMotion(progress: number, uploadGeometry: boolean) {
    const flow = tuning.flow;
    const { compositionPreset = 'original' } = tuning;
    const arcPreset = isRadialEchoArcPreset(compositionPreset) ? compositionPreset : undefined;
    // Keep at least 32% of each disc's local gradient and spacing even
    // when the sweep comes closest to alignment.
    let alignment = 0;
    if (tuning.motionPreset === 'sweep' && flow > 0) {
      const angle = 2 * Math.PI * progress;
      const envelope = (1 - Math.cos(angle)) * 0.5;
      alignment = 0.68 * Math.min(flow, 1) * envelope ** 3;
      gl!.uniform4f(
        uniforms.uAlignment,
        alignment,
        arcPreset ? 0.5 : -0.5,
        0.46,
        0.32 * Math.sin(angle),
      );
    } else if (geometryDirty) {
      gl!.uniform4f(uniforms.uAlignment, 0, 0, 0, 0);
    }
    const mirrorFan = arcPreset === 'lowerFan';
    if (geometryDirty) gl!.uniform1i(uniforms.uMirrorFan, Number(mirrorFan));
    const direction = arcPreset
      ? radialEchoCompositionPresets[arcPreset].centerY < 0
        ? 1
        : -1
      : 0;
    if (arcPreset === 'upperArcs' || arcPreset === 'lowerArcs') {
      // Integrate a cosine speed curve. At smoothing 0.8 the rate ranges
      // from 92% to 108%, with matching velocity and acceleration at wrap.
      const turn = 2 * Math.PI;
      const variation = 0.4 * (1 - tuning.motionSmoothness);
      const cycle = progress - (variation * Math.sin(progress * turn)) / turn;
      const angle = cycle * turn;
      const travel = flow * 0.04 * Math.sin(angle);
      const drift = flow * 0.04 * (Math.cos(angle) - 1);
      gl!.uniform4f(uniforms.uArc, direction, travel, drift, 0.018);
      gl!.uniform2f(uniforms.uCenter, tuning.centerX, tuning.centerY);
      gl!.uniform2f(
        uniforms.uRepeat,
        (1 - alignment) * tuning.repeatX,
        (1 - alignment) * tuning.repeatY,
      );
      gl!.uniform1f(uniforms.uRadius, tuning.radius * tuning.zoom);
      gl!.uniform1f(uniforms.uRingLog, Math.log(tuning.ringScale));
      gl!.uniform1f(uniforms.uRotation, (tuning.ringRotation * Math.PI) / 180);
      gl!.uniform2f(uniforms.uGradient, tuning.gradientX, tuning.gradientY);
      gl!.uniform1f(uniforms.uGradientRadius, tuning.gradientRadius);
      const phase = tuning.colorPhase - 0.085 - cycle;
      gl!.uniform1f(uniforms.uPhase, phase - Math.floor(phase));
      geometryDirty = false;
      return;
    }
    // Fans use the arc shader's normalized center.
    if (geometryDirty) gl!.uniform4f(uniforms.uArc, direction, 0, 0, arcPreset ? 0.018 : 0);
    if (flow > 0) sampleFlow(progress, tuning.motionSmoothness, flowPose, flowSmoothPose);
    if (uploadGeometry) {
      const baseline = radialEchoFlowBaseline;
      // Reflect the animated offsets as well as the starting fan geometry.
      const positionFlow = mirrorFan ? -flow : flow;
      gl!.uniform2f(
        uniforms.uCenter,
        (tuning.centerX + (flow > 0 ? positionFlow * (flowPose[0] - baseline.centerX) : 0)) *
          (arcPreset ? 1 : spanX),
        (tuning.centerY + (flow > 0 ? positionFlow * (flowPose[1] - baseline.centerY) : 0)) *
          (arcPreset ? 1 : spanY),
      );
      gl!.uniform2f(
        uniforms.uRepeat,
        (1 - alignment) *
          (tuning.repeatX + (flow > 0 ? positionFlow * (flowPose[2] - baseline.repeatX) : 0)),
        (1 - alignment) *
          (tuning.repeatY + (flow > 0 ? positionFlow * (flowPose[3] - baseline.repeatY) : 0)),
      );
      gl!.uniform1f(
        uniforms.uRadius,
        tuning.radius *
          tuning.zoom *
          (flow > 0 ? Math.pow(flowPose[4] / baseline.radius, flow) : 1),
      );
      gl!.uniform1f(
        uniforms.uRingLog,
        Math.log(
          Math.max(
            1.01,
            tuning.ringScale + (flow > 0 ? flow * (flowPose[5] - baseline.ringScale) : 0),
          ),
        ),
      );
      const rotation = Math.fround(
        ((tuning.ringRotation + (flow > 0 ? flow * (flowPose[6] - baseline.ringRotation) : 0)) *
          Math.PI) /
          180,
      );
      gl!.uniform1f(uniforms.uRotation, rotation);
      gl!.uniform2f(
        uniforms.uGradient,
        tuning.gradientX + (flow > 0 ? flow * (flowPose[7] - baseline.gradientX) : 0),
        tuning.gradientY + (flow > 0 ? flow * (flowPose[8] - baseline.gradientY) : 0),
      );
      gl!.uniform1f(
        uniforms.uGradientRadius,
        tuning.gradientRadius *
          (flow > 0 ? Math.pow(flowPose[9] / baseline.gradientRadius, flow) : 1),
      );
      geometryDirty = false;
    }
    const colorPhase =
      tuning.colorPhase +
      progress +
      (flow > 0 ? flow * (flowPose[10] - radialEchoFlowBaseline.colorPhase - progress) : 0);
    gl!.uniform1f(uniforms.uPhase, ((colorPhase % 1) + 1) % 1);
  }
  function render(now: number) {
    frame = 0;
    if (!visible()) {
      lastTick = null;
      return;
    }
    const forced = dirty;
    // Browsers can quantize rAF timestamps to 0.1 or 1 ms. Comparing elapsed
    // time to an exact 16.667 ms period discards valid 60 Hz frames. Keeping an
    // accumulated deadline avoids drift and works with fractional refresh rates.
    if (!forced && now + 1 < nextDraw) {
      pace();
      return;
    }
    advanceClock(now);
    const uploadGeometry = geometryDirty || uniformsDirty || tuning.flow > 0;
    if (uniformsDirty) {
      spanX = cssWidth / Math.min(cssWidth, cssHeight);
      spanY = cssHeight / Math.min(cssWidth, cssHeight);
      gl!.viewport(0, 0, canvas.width, canvas.height);
      gl!.useProgram(program);
      gl!.uniform2f(uniforms.uSize, canvas.width, canvas.height);
      gl!.uniform2f(uniforms.uSpan, spanX, spanY);
      gl!.uniform2f(uniforms.uBlurCenter, tuning.blurCenterX * spanX, tuning.blurCenterY * spanY);
      gl!.uniform1f(uniforms.uGradientCurve, tuning.gradientCurve);
      gl!.uniform1f(uniforms.uBalance, tuning.colorBalance);
      gl!.uniform1f(uniforms.uBlur, tuning.blur);
      gl!.uniform1i(uniforms.uBlurSamples, tuning.blurSamples);
      gl!.uniform1f(uniforms.uGrain, tuning.grain);
      gl!.uniform1f(uniforms.uGrainSize, (tuning.grainSize * canvas.width) / cssWidth);
      gl!.uniform1f(uniforms.uSeed, tuning.seed);
      gl!.uniform4f(
        uniforms.uStops,
        tuning.blueStop,
        tuning.pinkStop,
        tuning.redStop,
        tuning.wineStop,
      );
      gl!.uniform1i(uniforms.uPaletteLut, 0);
      uniformsDirty = false;
    }
    if (paletteDirty) uploadPalette();
    const progress = (((tuning.phase + offset) % 1) + 1) % 1;
    uploadMotion(progress, uploadGeometry);
    if (colorsDirty) {
      for (let index = 0; index < colorUniformNames.length; index++) {
        gl!.uniform3f(
          uniforms[colorUniformNames[index]],
          colors[index * 3],
          colors[index * 3 + 1],
          colors[index * 3 + 2],
        );
      }
      colorsDirty = false;
    }
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    if (!ready) {
      host!.dataset.echoReady = 'true';
      ready = true;
    }
    dirty = false;
    const interval = 1000 / tuning.maxFps;
    nextDraw = forced || !Number.isFinite(nextDraw) ? now + interval : nextDraw + interval;
    // A genuinely late frame skips missed deadlines instead of drawing a burst.
    if (nextDraw <= now) nextDraw = now + interval;
    pace();
  }
  function release() {
    if (program && !lost) gl!.deleteProgram(program);
    if (paletteTexture && !lost) gl!.deleteTexture(paletteTexture);
    paletteTexture = null;
    paletteSize = 0;
    program = null;
    ready = false;
    delete host!.dataset.echoReady;
  }
  function initialize() {
    if (disposed) return;
    let next: WebGLProgram | null = null;
    const shaders: WebGLShader[] = [];
    try {
      for (const [type, source] of [
        [gl!.VERTEX_SHADER, radialEchoVertex],
        [gl!.FRAGMENT_SHADER, radialEchoFragment],
      ] as const) {
        const shader = gl!.createShader(type);
        if (!shader) throw new Error('Shader allocation failed');
        shaders.push(shader);
        gl!.shaderSource(shader, source);
        gl!.compileShader(shader);
        if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS))
          throw new Error(gl!.getShaderInfoLog(shader) || 'Shader compilation failed');
      }
      next = gl!.createProgram();
      if (!next) throw new Error('Program allocation failed');
      for (const shader of shaders) gl!.attachShader(next, shader);
      gl!.linkProgram(next);
      if (!gl!.getProgramParameter(next, gl!.LINK_STATUS))
        throw new Error(gl!.getProgramInfoLog(next) || 'Shader linking failed');
      release();
      program = next;
      lost = false;
      nextDraw = -Infinity;
      uniformsDirty = geometryDirty = colorsDirty = true;
      maxBufferSize = Math.min(4096, gl!.getParameter(gl!.MAX_RENDERBUFFER_SIZE));
      for (const name of uniformNames) uniforms[name] = gl!.getUniformLocation(program, name);
      resolveColors();
      initializePalette();
      measure();
      request();
    } catch {
      if (next) gl!.deleteProgram(next);
      release();
      lost = true;
    } finally {
      for (const shader of shaders) gl!.deleteShader(shader);
    }
  }
  function visibility() {
    cancel();
    request(true);
  }
  function colorChange() {
    if (resolveColors()) request(true);
  }
  function contextLost(event: Event) {
    event.preventDefault();
    cancel();
    lost = true;
    program = null;
    paletteTexture = null;
    paletteSize = 0;
    ready = false;
    delete host!.dataset.echoReady;
  }
  function contextRestored() {
    if (!disposed) {
      lost = false;
      initialize();
    }
  }
  const resize = new win.ResizeObserver(measure);
  resize.observe(host);
  const intersection = new win.IntersectionObserver(([entry]) => {
    if (inView === entry.isIntersecting) return;
    inView = entry.isIntersecting;
    visibility();
  });
  intersection.observe(host);
  const theme = new win.MutationObserver(colorChange);
  theme.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme', 'style'],
  });
  theme.observe(host, { attributes: true, attributeFilter: ['class', 'style'] });
  doc.addEventListener('visibilitychange', visibility);
  win.addEventListener('resize', measure);
  motion.addEventListener('change', visibility);
  canvas.addEventListener('webglcontextlost', contextLost);
  canvas.addEventListener('webglcontextrestored', contextRestored);
  initialize();

  return {
    update(next: RenderSettings) {
      const normalized = normalizeRadialEcho(next);
      let recolor = false,
        staticChanged = false,
        geometryChanged = false,
        layoutChanged = false;
      for (const name of colorNames) recolor ||= normalized[name] !== tuning[name];
      for (const name of staticTuningNames) staticChanged ||= normalized[name] !== tuning[name];
      for (const name of geometryTuningNames) geometryChanged ||= normalized[name] !== tuning[name];
      for (const name of layoutTuningNames) layoutChanged ||= normalized[name] !== tuning[name];
      for (const name of paletteTuningNames)
        paletteDirty ||= Math.fround(normalized[name]) !== Math.fround(tuning[name]);
      if (visible()) advanceClock(win.performance.now());
      if (normalized.paused !== tuning.paused) imperativePaused = null;
      if (normalized.compositionPreset !== tuning.compositionPreset) offset = 0;
      tuning = normalized;
      lastTick = visible() && moving() ? win.performance.now() : null;
      uniformsDirty ||= staticChanged;
      geometryDirty ||= geometryChanged;
      cancel(false);
      if (recolor) resolveColors();
      if (layoutChanged) measure();
      request(true);
    },
    reset() {
      offset = 0;
      cancel();
      request(true);
    },
    seek(seconds: number) {
      if (!Number.isFinite(seconds)) return;
      offset = (seconds * tuning.speed) % 1;
      cancel();
      request(true);
    },
    pause() {
      if (visible()) advanceClock(win.performance.now());
      imperativePaused = true;
      cancel();
      request(true);
    },
    play() {
      imperativePaused = false;
      cancel();
      request(true);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancel();
      resize.disconnect();
      intersection.disconnect();
      theme.disconnect();
      doc.removeEventListener('visibilitychange', visibility);
      win.removeEventListener('resize', measure);
      motion.removeEventListener('change', visibility);
      canvas.removeEventListener('webglcontextlost', contextLost);
      canvas.removeEventListener('webglcontextrestored', contextRestored);
      release();
      probe?.remove();
    },
  };
}
