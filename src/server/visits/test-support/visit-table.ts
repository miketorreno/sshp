/**
 * An in-memory stand-in for the visit table and the clinical records that hang
 * off it: vitals, orders, notes, diagnoses and procedures, plus the medication
 * catalogue an order names. Tests seed a clinic's rows, then observe which visits
 * a read returns, which records are hidden after an archive, and whether a write
 * destroyed a row. They never assert on the queries a module issues, so the
 * module stays free to change how it asks the database.
 *
 * It understands only the query features the visit surface uses: equality, `in`,
 * `not`, date comparisons (`gte`, `lt`), `orderBy` by several keys, `skip`,
 * `take`, `count`, `select`, and `include` of a single record or a list of
 * records, nested. A record that belongs to another visit is joined the way the
 * database joins it, so the double cannot answer a question the database would
 * not.
 */

import {
  makeEventTable,
  type EventTable,
} from "@/server/archive-events/test-support/event-table";

type Row = Record<string, unknown>;
type Condition = Record<string, unknown> | null | undefined;
type Select = Record<string, boolean> | undefined;
type Include = Record<string, boolean | RelationQuery> | undefined;
type RelationQuery = {
  where?: Condition;
  orderBy?: Record<string, "asc" | "desc">;
  take?: number;
  select?: Select;
  include?: Include;
};

type Args = {
  where?: Condition;
  orderBy?: Record<string, "asc" | "desc">;
  skip?: number;
  take?: number;
  select?: Select;
  include?: Include;
};

type Table = {
  findMany: (args?: Args) => Promise<Row[]>;
  findFirst: (args?: Args) => Promise<Row | null>;
  /** How many rows a `where` matches, which is a different question from a page. */
  count: (args?: { where?: Condition }) => Promise<number>;
  create: (args: { data: Row }) => Promise<Row>;
  update: (args: { where: { id: string }; data: Row }) => Promise<Row>;
  delete: (args: { where: { id: string } }) => Promise<Row>;
};

type Store = {
  visit: Table;
  vitals: Table;
  labOrder: Table;
  imagingOrder: Table;
  medicationOrder: Table;
  medication: Table;
  patient: Pick<Table, "findFirst">;
  archiveRestoreEvent: EventTable;
};

type Collections = {
  patients: Row[];
  users: Row[];
  medications: Row[];
  visits: Row[];
  vitals: Row[];
  labOrders: Row[];
  imagingOrders: Row[];
  medOrders: Row[];
  clinicalNotes: Row[];
  diagnoses: Row[];
  procedures: Row[];
  archiveRestoreEvents: Row[];
};

export type VisitTable = {
  prisma: Store & {
    /**
     * Runs a write unit the way the database does: every change inside it lands
     * together, and a failure inside it leaves no change behind.
     */
    $transaction: <T>(run: (tx: Store) => Promise<T>) => Promise<T>;
  };
  visits: Row[];
  vitals: Row[];
  labOrders: Row[];
  imagingOrders: Row[];
  medOrders: Row[];
  clinicalNotes: Row[];
  diagnoses: Row[];
  procedures: Row[];
  patients: Row[];
  users: Row[];
  medications: Row[];
  /** The archive/restore events written, in the order they were appended. */
  events: Row[];
  /** Ids a caller tried to delete. The visit surface must never fill this. */
  destroyed: string[];
  /** Collections a transaction changed without going through it. */
  leakedWrites: string[];
  findVisit: (id: string) => Row | undefined;
  findVitals: (id: string) => Row | undefined;
  findLabOrder: (id: string) => Row | undefined;
  findImagingOrder: (id: string) => Row | undefined;
  findMedOrder: (id: string) => Row | undefined;
};

/** The child collections a visit owns, and the visit column that joins them. */
const VISIT_CHILDREN = {
  vitals: "vitals",
  labOrders: "labOrders",
  imagingOrders: "imagingOrders",
  medOrders: "medOrders",
  clinicalNotes: "clinicalNotes",
  diagnoses: "diagnoses",
  procedures: "procedures",
} as const;

/** The single-record relations a row can include, and the column that joins it. */
const RECORD_RELATIONS = {
  patient: { column: "patientId", collection: "patients" },
  provider: { column: "providerId", collection: "users" },
  createdBy: { column: "createdById", collection: "users" },
  updatedBy: { column: "updatedById", collection: "users" },
  recordedBy: { column: "recordedById", collection: "users" },
  orderedBy: { column: "orderedById", collection: "users" },
  author: { column: "authorId", collection: "users" },
  performedBy: { column: "performedById", collection: "users" },
  diagnosedBy: { column: "diagnosedById", collection: "users" },
  medication: { column: "medicationId", collection: "medications" },
  visit: { column: "visitId", collection: "visits" },
} as const satisfies Record<
  string,
  { column: string; collection: keyof Collections }
>;

/** The owner column a child row is joined on, so a list only holds its own rows. */
const CHILD_OWNER: Record<keyof typeof VISIT_CHILDREN, string> = {
  vitals: "visitId",
  labOrders: "visitId",
  imagingOrders: "visitId",
  medOrders: "visitId",
  clinicalNotes: "visitId",
  diagnoses: "visitId",
  procedures: "visitId",
};

/** The values the schema fills in for a new order, so a created order reads whole. */
const ORDER_DEFAULTS: Row = {
  orderedAt: new Date("2026-03-02T09:35:00.000Z"),
  completedAt: null,
  orderStatus: "REQUESTED",
};

export function createVisitTable(seed: Partial<Collections> = {}): VisitTable {
  const collections: Collections = {
    patients: rows(seed.patients),
    users: rows(seed.users),
    medications: rows(seed.medications),
    visits: rows(seed.visits),
    vitals: rows(seed.vitals),
    labOrders: rows(seed.labOrders),
    imagingOrders: rows(seed.imagingOrders),
    medOrders: rows(seed.medOrders),
    clinicalNotes: rows(seed.clinicalNotes),
    diagnoses: rows(seed.diagnoses),
    procedures: rows(seed.procedures),
    archiveRestoreEvents: rows(seed.archiveRestoreEvents),
  };
  const destroyed: string[] = [];
  /** Collections a transaction changed without going through it. */
  const leakedWrites: string[] = [];

  const table = (name: keyof typeof VISIT_CHILDREN, defaults?: Row) =>
    makeTable(
      collections[name],
      `visit-${name}`,
      destroyed,
      () => collections,
      defaults,
    );

  const store: Store = {
    visit: makeTable(collections.visits, "visit", destroyed, () => collections),
    vitals: table("vitals"),
    labOrder: table("labOrders", ORDER_DEFAULTS),
    imagingOrder: table("imagingOrders", ORDER_DEFAULTS),
    medicationOrder: table("medOrders", ORDER_DEFAULTS),
    medication: makeTable(
      collections.medications,
      "medication",
      destroyed,
      () => collections,
    ),
    patient: {
      findFirst: async ({ where, select }: Args = {}) => {
        const found = collections.patients.find((row) => matches(row, where));

        return found ? hydrate(found, { include: undefined, select }) : null;
      },
    },
    archiveRestoreEvent: makeEventTable(collections.archiveRestoreEvents),
  };

  return {
    prisma: {
      ...store,
      $transaction: async <T>(run: (tx: Store) => Promise<T>): Promise<T> => {
        const before = snapshot(collections);
        const vended = new Set<string>();
        // The transaction vends its own delegates, so a write that reached the
        // pool instead can be told apart from one the transaction can undo. Both
        // write to the same in-memory rows, so without this the double would
        // happily report a rolled-back archive as undone either way.
        const tx = new Proxy(store, {
          get: (target, key: string) => {
            if (key in DELEGATE_COLLECTIONS) vended.add(key);

            return target[key as keyof Store];
          },
        });

        const recordLeaks = () => {
          for (const [delegate, collection] of Object.entries(
            DELEGATE_COLLECTIONS,
          )) {
            if (vended.has(delegate)) continue;
            if (!changed(collections, before, collection)) continue;

            leakedWrites.push(collection);
          }
        };

        try {
          const written = await run(tx);

          recordLeaks();

          return written;
        } catch (error) {
          // Asked for before the undo, or the undo hides the very write this
          // is here to notice.
          recordLeaks();
          restore(collections, before);
          throw error;
        }
      },
    },
    ...collections,
    events: collections.archiveRestoreEvents,
    destroyed,
    leakedWrites,
    findVisit: (id: string) => collections.visits.find((row) => row.id === id),
    findVitals: (id: string) => collections.vitals.find((row) => row.id === id),
    findLabOrder: (id: string) => collections.labOrders.find((row) => row.id === id),
    findImagingOrder: (id: string) =>
      collections.imagingOrders.find((row) => row.id === id),
    findMedOrder: (id: string) => collections.medOrders.find((row) => row.id === id),
  };
}

function makeTable(
  stored: Row[],
  idPrefix: string,
  destroyed: string[],
  collections: () => Collections,
  defaults: Row = {},
): Table {
  return {
    findMany: async ({
      where,
      orderBy,
      skip = 0,
      take,
      select,
      include,
    } = {}) => {
      const found = stored
        .filter((row) => matches(withRecords(row, collections()), where))
        .map((row) =>
          hydrate(row, { select, include, collections: collections() }),
        );

      sort(found, orderBy);

      return found.slice(skip, take === undefined ? undefined : skip + take);
    },
    findFirst: async ({ where, select, include } = {}) => {
      const found = stored.find((row) =>
        matches(withRecords(row, collections()), where),
      );

      return found
        ? hydrate(found, { select, include, collections: collections() })
        : null;
    },
    count: async ({ where } = {}) =>
      stored.filter((row) => matches(withRecords(row, collections()), where))
        .length,
    create: async ({ data }) => {
      const created: Row = {
        id: `${idPrefix}-${nextSerial(stored, idPrefix)}`,
        startDateTime: new Date("2026-03-01T00:00:00.000Z"),
        recordedAt: new Date("2026-03-01T00:00:00.000Z"),
        createdAt: new Date("2026-03-01T00:00:00.000Z"),
        updatedAt: new Date("2026-03-01T00:00:00.000Z"),
        deletedAt: null,
        ...defaults,
        ...data,
      };

      stored.push(created);

      return { ...created };
    },
    update: async ({ where, data }) => {
      const row = stored.find((candidate) => candidate.id === where.id);

      if (!row) throw new Error(`no ${idPrefix} ${where.id} to update`);

      Object.assign(row, data, {
        updatedAt: new Date("2026-03-01T00:00:00.000Z"),
      });

      return { ...row };
    },
    delete: async ({ where }) => {
      const index = stored.findIndex((row) => row.id === where.id);

      if (index === -1) throw new Error(`no ${idPrefix} ${where.id} to delete`);

      destroyed.push(where.id);
      const [removed] = stored.splice(index, 1);

      return { ...removed };
    },
  };
}

function rows(seed: Row[] | undefined): Row[] {
  return (seed ?? []).map((row) => ({ ...row }));
}

/** Which in-memory collection each Prisma delegate stands for. */
const DELEGATE_COLLECTIONS = {
  visit: "visits",
  vitals: "vitals",
  labOrder: "labOrders",
  imagingOrder: "imagingOrders",
  medicationOrder: "medOrders",
  medication: "medications",
  patient: "patients",
  archiveRestoreEvent: "archiveRestoreEvents",
} as const satisfies Record<string, keyof Collections>;

function snapshot(collections: Collections): Row[][] {
  return Object.values(collections).map((stored) =>
    stored.map((row) => ({ ...row })),
  );
}

function restore(collections: Collections, before: Row[][]): void {
  const names = Object.keys(collections) as (keyof Collections)[];

  names.forEach((name, index) => {
    const target = collections[name] as Row[];
    target.splice(0, target.length, ...(before[index] as Row[]));
  });
}

/** Whether a collection holds anything other than what the snapshot recorded. */
function changed(
  collections: Collections,
  before: Row[][],
  collection: keyof Collections,
): boolean {
  const was = before[Object.keys(collections).indexOf(collection)] ?? [];
  const now = collections[collection] as Row[];

  if (was.length !== now.length) return true;

  return was.some(
    (row, index) => JSON.stringify(row) !== JSON.stringify(now[index]),
  );
}

/**
 * Resolves every single-record relation a row owns, so a `where` clause can cross
 * into a related record the way the database's join would.
 */
function withRecords(row: Row, collections: Collections): Row {
  const joined: Row = { ...row };

  for (const [name, { column, collection }] of Object.entries(
    RECORD_RELATIONS,
  )) {
    if (column in row) {
      joined[name] =
        collections[collection].find(
          (candidate) => candidate.id === row[column],
        ) ?? null;
    }
  }

  return joined;
}

function hydrate(
  row: Row,
  {
    select,
    include,
    collections,
  }: { select?: Select; include?: Include; collections?: Collections },
): Row {
  if (!include) return select ? project(row, select) : { ...row };

  const hydrated: Row = select ? project(row, select) : { ...row };

  for (const [name, query] of Object.entries(include)) {
    if (name in VISIT_CHILDREN) {
      hydrated[name] = children(
        row,
        name as keyof typeof VISIT_CHILDREN,
        query,
        collections,
      );
      continue;
    }

    const relation = RECORD_RELATIONS[name as keyof typeof RECORD_RELATIONS];

    if (!relation) continue;

    const related = collections?.[relation.collection].find(
      (candidate) => candidate.id === row[relation.column],
    );

    // A relation asked for with its own query resolves through that query, so a
    // read that includes the patient of the visit it includes is answered with
    // the same patient the database would join.
    hydrated[name] = related
      ? hydrate(related, {
          ...(typeof query === "object" ? query : {}),
          collections,
        })
      : null;
  }

  return hydrated;
}

function children(
  row: Row,
  name: keyof typeof VISIT_CHILDREN,
  query: boolean | RelationQuery,
  collections: Collections | undefined,
): Row[] {
  if (query === false) return [];
  if (!collections) return [];

  const { where, orderBy, take, select, include } = query as RelationQuery;
  const owner = CHILD_OWNER[name];
  const found = collections[VISIT_CHILDREN[name]]
    .filter((child) => child[owner] === row.id && matches(child, where))
    .map((child) => hydrate(child, { select, include, collections }));

  sort(found, orderBy);

  return found.slice(0, take);
}

function sort(
  rows: Row[],
  orderBy: Record<string, "asc" | "desc"> | undefined,
) {
  // Applied from the least significant key, because each `sort` is stable: the
  // first key named has to be the one that decides, the way SQL orders by it.
  for (const [field, direction] of Object.entries(orderBy ?? {}).reverse()) {
    rows.sort((left, right) => compare(left[field], right[field], direction));
  }
}

/** The lowest serial the table has not handed out yet for this row prefix. */
function nextSerial(stored: Row[], prefix: string): number {
  let serial = stored.length + 1;

  while (stored.some((row) => row.id === `${prefix}-${serial}`)) {
    serial += 1;
  }

  return serial;
}

function matches(row: Row, where: Condition): boolean {
  if (!where) return true;

  return Object.entries(where).every(([field, condition]) =>
    matchesField(row[field], condition),
  );
}

function matchesField(value: unknown, condition: unknown): boolean {
  if (condition === null || condition === undefined) return value == null;

  if (isRecord(condition)) {
    // A range names both ends of the same comparison, so every bound has to
    // hold, the way a single SQL predicate does.
    if (hasRangeOperator(condition)) {
      return (
        (condition.gte === undefined ||
          compareDates(value, condition.gte) >= 0) &&
        (condition.gt === undefined || compareDates(value, condition.gt) > 0) &&
        (condition.lt === undefined || compareDates(value, condition.lt) < 0) &&
        (condition.lte === undefined || compareDates(value, condition.lte) <= 0)
      );
    }

    if (condition.in !== undefined) {
      return (condition.in as unknown[]).includes(value);
    }
    // `not: null` is how a read asks for the archived rows, the mirror of every
    // active rule in the clinical reads.
    if (condition.not !== undefined) return value !== condition.not;
    // A condition over a joined record, such as the archived patient a visit
    // would otherwise inherit.
    if (isRecord(value) && !hasOperator(condition)) {
      return matches(value, condition);
    }
  }

  return value === condition;
}

function hasOperator(condition: Record<string, unknown>): boolean {
  return ["in", "gte", "lt", "gt", "lte", "contains", "not"].some(
    (operator) => operator in condition,
  );
}

function hasRangeOperator(condition: Record<string, unknown>): boolean {
  return ["gte", "lt", "gt", "lte"].some(
    (operator) => condition[operator] !== undefined,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !(value instanceof Date) &&
    !Array.isArray(value)
  );
}

function compareDates(value: unknown, bound: unknown): number {
  const left = time(value);
  const right = time(bound);

  return left === right ? 0 : left < right ? -1 : 1;
}

/**
 * Orders two values the way the database orders them.
 *
 * Dates and instants compare as moments, and anything else compares as text — an id
 * is ordered as text, which is what the id tie-break in an archive list relies on.
 * Treating an id as a date would make every id the same value and leave the rows in
 * whatever order they were stored in, which is the one thing a tie-break exists to
 * prevent.
 */
function compare(
  left: unknown,
  right: unknown,
  direction: "asc" | "desc",
): number {
  const order =
    left instanceof Date || right instanceof Date
      ? compareDates(left, right)
      : compareText(left, right);

  return direction === "desc" ? -order : order;
}

function compareText(left: unknown, right: unknown): number {
  const leftText = String(left);
  const rightText = String(right);

  if (leftText === rightText) return 0;

  return leftText < rightText ? -1 : 1;
}

function time(value: unknown): number {
  if (value instanceof Date) return value.getTime();

  const parsed = new Date(String(value)).getTime();

  return Number.isNaN(parsed) ? 0 : parsed;
}

function project(row: Row, select: Select): Row {
  if (!select) return { ...row };

  return Object.fromEntries(
    Object.entries(row).filter(([field]) => select[field]),
  );
}
