export const RIDE_SHARING = `flow right
  rider: Rider app {pill}
  driver: Driver app {pill}
  group core: Core services
    gateway: API gateway {hexagon}
    tracking: Live tracking {blue}
    matching: Matching {blue}
    payments: Payments {green}
    notify: Notifications {violet}
    trips: Trips {database}
  push: Push provider {cloud}
  bank: Payment provider {cloud}
  rider -> gateway: Request ride
  driver -> gateway: Location updates
  driver --> tracking: Stream position
  gateway -> matching: Find driver
  matching -> trips: Save trip
  matching -> notify: Trip matched
  matching -> driver: Offer ride
  gateway -> payments: Charge fare
  payments -> bank: Card charge
  notify -> push: Send alert
  push --> rider: Driver is coming
  push --> driver: New ride
  tracking --> rider: Live map
`;

export const DECISIONS = `flow down
  start: Rent or buy? {pill}
  money: Finances: can you afford the down payment and monthly costs? {diamond yellow}
  start -> money: Begin
  save: Keep renting and build savings {pink}
  money -> save: No
  money -> life: Yes
  group later: Settling down
    life: Lifestyle: do you want to stay put and take on upkeep? {diamond yellow}
    flex: Renting keeps you flexible {pink}
    stay: Will you stay 5+ years? {diamond yellow}
  life -> flex: No
  life -> stay: Yes
  stay -> buy: Yes
  stay -> start: Not sure
  stay -> save: No
  buy: Buying is likely a good fit {green}
`;
