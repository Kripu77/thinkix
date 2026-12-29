export const MERMAID_EXAMPLES = {
  flowchart: {
    label: 'Flowchart',
    source: `flowchart TD
    idea([New idea]) --> shaped{Is it shaped?}
    shaped -- Not yet --> notes[/Collect notes/]
    notes --> shaped
    shaped -- Yes --> build[Build it]
    build --> store[(Database)]
    build --> review{{Review}}
    review -- Changes --> build
    review -- Approved --> ship([Ship])`,
  },
  architecture: {
    label: 'Architecture',
    source: `flowchart LR
    subgraph client [Browser]
        board[Board] --> sync[Sync engine]
    end
    subgraph server [Server]
        api[API routes] --> auth{Signed in?}
        auth -- Yes --> data[(Postgres)]
        auth -. No .-> login[Sign in]
    end
    sync <--> api
    data --> cache[(Cache)]`,
  },
  sequence: {
    label: 'Sequence',
    source: `sequenceDiagram
    autonumber
    actor User
    participant App
    participant API
    User->>App: Save board
    App->>+API: PUT /boards/42
    alt Up to date
        API-->>App: 200 OK
    else Conflict
        API--xApp: 409 Conflict
    end
    deactivate API
    Note over User,App: Changes stay on the device
    App-->>User: Saved`,
  },
  class: {
    label: 'Class',
    source: `classDiagram
    class Board {
        +UUID id
        +String name
        +addElement()
    }
    class Element {
        <<abstract>>
        +Point position
        +move()
    }
    class Shape {
        +String fill
    }
    Board "1" *-- "many" Element : contains
    Element <|-- Shape
    Element <|-- Connector
    Connector ..> Shape : joins`,
  },
  state: {
    label: 'State',
    source: `stateDiagram-v2
    [*] --> Draft
    Draft --> Review : submit
    state Review {
        [*] --> Waiting
        Waiting --> Reading : opened
    }
    Review --> Draft : changes
    Review --> Published : approve
    Published --> [*]`,
  },
  er: {
    label: 'Entity relationship',
    source: `erDiagram
    USER ||--o{ BOARD : owns
    BOARD ||--|{ ELEMENT : holds
    USER }|..|{ TEAM : joins
    BOARD {
        uuid id PK
        string name
        uuid owner FK
    }`,
  },
} as const;

export type MermaidExample = keyof typeof MERMAID_EXAMPLES;
