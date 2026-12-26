import type { ListItem } from "./tracker-list";

export interface ReadyMade {
  key: string;
  title: string;
  /** The name of a Lucide icon. */
  icon: string;
  kind: "LIST" | "AMOUNT" | "DAILY";
  /** What is counted, in the plural. */
  unit: string;
  perDay: number | null;
  items: ListItem[];
}

/** Items of each group, one per line. */
const listOf = (groups: Record<string, string>): ListItem[] =>
  Object.entries(groups).flatMap(([group, lines]) =>
    lines
      .trim()
      .split("\n")
      .map((line) => ({
        title: line.trim(),
        group: group || null,
        link: null,
      })),
  );

const APTITUDE = listOf({
  Numbers: `Number system
    HCF and LCM
    Percentages
    Profit and loss
    Simple and compound interest
    Ratio and proportion
    Averages
    Mixtures
    Time and work
    Pipes and cisterns
    Time, speed and distance
    Boats and streams
    Permutations and combinations
    Probability
    Tables and charts`,
  Reasoning: `Number series
    Coding and decoding
    Blood relations
    Directions
    Seating arrangement
    Syllogisms
    Puzzles
    Data sufficiency`,
  English: `Reading comprehension
    Sentence correction
    Sentences in the right order
    Synonyms and antonyms
    Fill in the blanks`,
});

const GATE = listOf({
  "Engineering mathematics": `Propositional and first order logic
    Sets, relations and functions
    Partial orders and lattices
    Groups
    Graphs: connectivity, matching, colouring
    Counting, recurrence relations, generating functions
    Matrices and determinants
    Systems of linear equations
    Eigenvalues and eigenvectors
    Limits, continuity and differentiability
    Maxima and minima, mean value theorem
    Integration
    Random variables and distributions
    Mean, median, mode and standard deviation
    Conditional probability and Bayes theorem`,
  "Digital logic": `Boolean algebra and minimisation
    Combinational circuits
    Sequential circuits
    Number representation and computer arithmetic`,
  "Computer organisation": `Machine instructions and addressing modes
    ALU, data path and control unit
    Pipelining and hazards
    Cache and main memory
    Input and output: interrupts and DMA`,
  "Programming and data structures": `Programming in C
    Recursion
    Arrays, stacks and queues
    Linked lists
    Trees and binary search trees
    Heaps
    Graphs`,
  Algorithms: `Time and space complexity
    Searching, sorting and hashing
    Divide and conquer
    Greedy algorithms
    Dynamic programming
    Graph traversals
    Minimum spanning trees
    Shortest paths`,
  "Theory of computation": `Regular expressions and finite automata
    Context-free grammars and pushdown automata
    Regular and context-free languages, pumping lemma
    Turing machines and undecidability`,
  Compilers: `Lexical analysis
    Parsing
    Syntax-directed translation
    Runtime environments
    Intermediate code generation
    Local optimisation and data flow analysis`,
  "Operating systems": `System calls, processes and threads
    Communication between processes
    Concurrency and synchronisation
    Deadlock
    CPU and I/O scheduling
    Memory management and virtual memory
    File systems`,
  Databases: `ER model
    Relational algebra and tuple calculus
    SQL
    Integrity constraints and normal forms
    File organisation and indexing
    Transactions and concurrency control`,
  "Computer networks": `Layers: OSI and TCP/IP
    Packet, circuit and virtual circuit switching
    Framing, error detection and medium access
    Ethernet and bridging
    Routing: distance vector and link state
    IP addressing, CIDR and fragmentation
    ARP, DHCP, ICMP and NAT
    Flow control and congestion control
    UDP, TCP and sockets
    DNS, HTTP, SMTP and FTP`,
});

const NEET_BIOLOGY = listOf({
  "Class 11": `The Living World
    Biological Classification
    Plant Kingdom
    Animal Kingdom
    Morphology of Flowering Plants
    Anatomy of Flowering Plants
    Structural Organisation in Animals
    Cell: The Unit of Life
    Biomolecules
    Cell Cycle and Cell Division
    Photosynthesis in Higher Plants
    Respiration in Plants
    Plant Growth and Development
    Breathing and Exchange of Gases
    Body Fluids and Circulation
    Excretory Products and their Elimination
    Locomotion and Movement
    Neural Control and Coordination
    Chemical Coordination and Integration`,
  "Class 12": `Sexual Reproduction in Flowering Plants
    Human Reproduction
    Reproductive Health
    Principles of Inheritance and Variation
    Molecular Basis of Inheritance
    Evolution
    Human Health and Disease
    Microbes in Human Welfare
    Biotechnology: Principles and Processes
    Biotechnology and its Applications
    Organisms and Populations
    Ecosystem
    Biodiversity and Conservation`,
});

const JEE_MATHS = listOf({
  "Class 11": `Sets
    Relations and Functions
    Trigonometric Functions
    Complex Numbers and Quadratic Equations
    Linear Inequalities
    Permutations and Combinations
    Binomial Theorem
    Sequences and Series
    Straight Lines
    Conic Sections
    Introduction to Three Dimensional Geometry
    Limits and Derivatives
    Statistics
    Probability`,
  "Class 12": `Relations and Functions
    Inverse Trigonometric Functions
    Matrices
    Determinants
    Continuity and Differentiability
    Application of Derivatives
    Integrals
    Application of Integrals
    Differential Equations
    Vector Algebra
    Three Dimensional Geometry
    Linear Programming
    Probability`,
});

const MATHS_10 = listOf({
  "": `Real Numbers
    Polynomials
    Pair of Linear Equations in Two Variables
    Quadratic Equations
    Arithmetic Progressions
    Triangles
    Coordinate Geometry
    Introduction to Trigonometry
    Some Applications of Trigonometry
    Circles
    Areas Related to Circles
    Surface Areas and Volumes
    Statistics
    Probability`,
});

const SCIENCE_10 = listOf({
  "": `Chemical Reactions and Equations
    Acids, Bases and Salts
    Metals and Non-metals
    Carbon and its Compounds
    Life Processes
    Control and Coordination
    How do Organisms Reproduce?
    Heredity
    Light: Reflection and Refraction
    The Human Eye and the Colourful World
    Electricity
    Magnetic Effects of Electric Current
    Our Environment`,
});

const SQL = listOf({
  "Choose and sort": `All columns of all students
    Only names and cities
    Students of one city
    Students of three cities, with one condition
    Names that begin with A
    Students without a phone number
    The five oldest students
    Each city once`,
  "Count and add": `How many students there are
    How many there are in each city
    Cities with more than ten students
    The average mark of each course
    The best and the worst mark of each course
    The number of different courses each student takes
    Courses with an average below 50`,
  "Join two tables": `Each student with the name of the course
    All students, also those without a course
    Courses that nobody takes
    Students and their teacher, over three tables
    Pairs of students from the same city
    The number of students of each teacher
    Students who take both of two courses`,
  "A query in a query": `Students above the average mark
    The student with the best mark of each course
    The second best mark
    Courses with at least one student from one city
    Students who passed every course
    Each mark beside the average of its course`,
  "Text, dates and cases": `First and last name in one column
    Names in capital letters
    Students who joined this year
    Joined students for each month
    Days since the last hand-in
    Marks as pass or fail
    An empty value shown as a dash`,
  "Over a window": `A number for each row, best mark first
    The rank inside each course
    The three best of each course
    A running total by day
    The difference to the row before`,
  "Change data": `Add one student
    Add three at once
    Change the city of one student
    Raise all marks of one course by five
    Delete students without a course
    Two changes together, or none`,
  "Make a table": `A table with a key and a foreign key
    A column that cannot be empty
    A new column in a table with data
    An index, and the query it helps`,
});

const SKETCHES = listOf({
  "": `A cup
    Your left hand
    A shoe
    A leaf with its veins
    A chair
    Something from the kitchen
    A window and what is behind it
    Your bag
    A tree without leaves
    An egg and its shadow
    A crumpled paper
    A bicycle
    Somebody asleep
    A plant in a pot
    Three things on your table
    A bus stop
    Your own face
    A bird
    A bottle of glass
    Stairs
    A fruit, cut in half
    A street from above
    Hands that hold something
    A pair of glasses
    An animal from memory
    Clouds
    A door
    Somebody who is waiting
    Your room from the corner
    The first cup again`,
});

const books: ListItem[] = Array.from({ length: 12 }, (_, index) => ({
  title: `Book ${index + 1}`,
  group: null,
  link: null,
}));

const list = (
  key: string,
  title: string,
  icon: string,
  unit: string,
  items: ListItem[],
  perDay: number | null = 1,
): ReadyMade => ({ key, title, icon, kind: "LIST", unit, perDay, items });

const amount = (
  key: string,
  title: string,
  icon: string,
  unit: string,
  perDay: number,
): ReadyMade => ({ key, title, icon, kind: "AMOUNT", unit, perDay, items: [] });

/** For every learner, not only for code. Taking one makes an own copy. */
export const READY_MADE: readonly ReadyMade[] = [
  list("aptitude", "Aptitude for placements", "calculator", "topics", APTITUDE),
  list("gate-cs", "GATE Computer Science", "graduation-cap", "topics", GATE),
  list("neet-bio", "NEET Biology", "stethoscope", "chapters", NEET_BIOLOGY),
  list("jee-maths", "JEE Maths", "ruler", "chapters", JEE_MATHS),
  list("science-10", "Science, class 10", "leaf", "chapters", SCIENCE_10),
  list("maths-10", "Maths, class 10", "sigma", "chapters", MATHS_10),
  amount("english", "Spoken English", "languages", "minutes", 15),
  list("sql", "SQL in 50 queries", "layers", "queries", SQL, 2),
  list("sketches", "One sketch a day", "palette", "sketches", SKETCHES),
  list("books", "12 books in a year", "book-open", "books", books, null),
  amount("instrument", "An instrument", "music", "minutes", 20),
  {
    ...{ key: "walk", title: "A walk every day", icon: "footprints" },
    ...{ kind: "DAILY", unit: "", perDay: null, items: [] },
  },
];
