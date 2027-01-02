export type ExampleId = 'ride' | 'home' | 'launch';

const PHONE_WIDTH = '(width < 40rem)';

const EXAMPLES: Record<ExampleId, string> = {
  ride: `flow right
  rider: Rider app {phone}
  driver: Driver app {truck}
  gate: API gateway {globe}
  rider -> gate
  driver -> gate
  group core: Core services
    match: Matching | Finds the nearest driver {orange bolt}
    track: Live tracking | Every two seconds {pin}
    pay: Payments | Holds, then charges {card}
  gate -> match
  gate -> track
  gate -> pay
  trips: Trips {database}
  match -> trips
  track -> trips
  bank: Card company {cloud}
  pay --> bank: Charge`,
  home: `flow down
  move: Moving again within three years? {diamond}
  rent: Keep renting {pill}
  move -> rent: Yes
  saved: Deposit saved? {diamond}
  move -> saved: No
  save: Save first | Look again in six months {pill}
  saved -> save: No
  cost: Repayments fit your pay? {diamond}
  saved -> cost: Yes
  small: Look for a cheaper one {pill}
  cost -> small: No
  buy: Start looking {pill orange}
  cost -> buy: Yes`,
  launch: `mind Product launch
  - Who it’s for
    - The first ten customers
    - What they use today
  - Before the day
    - One clear page
    - A short demo
    - The price
  - Launch day
    - Post it
    - Email the list
    - Answer everyone
  - The week after
    - Call five users
    - Fix the top three things`,
};

export const readExample = (id: ExampleId) =>
  matchMedia(PHONE_WIDTH).matches ? EXAMPLES[id].replace(/^flow right/, 'flow down') : EXAMPLES[id];
