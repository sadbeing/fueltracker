import pg from "pg";

const SCHEMA = `
create table if not exists users(id serial primary key, username text unique not null, hash text not null);
create table if not exists vehicles(id serial primary key, user_id int not null, kind text not null, make text not null, model text not null,
  year int, fuel text not null, odo float8 not null default 0, oil_km int not null default 5000, oil_months int not null default 6,
  oil_last_km float8 not null default 0, oil_last_date text, added text, plate text, tank int, warn_km int not null default 500, warn_days int not null default 14, last_push text);
create table if not exists pay(id serial primary key, user_id int not null, name text not null);
create table if not exists fills(id serial primary key, user_id int not null, vehicle_id int not null, d text not null,
  litres float8 not null, price float8 not null, pay_id int);
create table if not exists kms(vehicle_id int not null, m text not null, km float8 not null, primary key(vehicle_id, m));
create table if not exists odo(id serial primary key, vehicle_id int not null, d text not null, odo float8 not null, level float8);
create table if not exists prices(d text primary key, petrol float8 not null, diesel float8 not null);
create table if not exists subs(endpoint text primary key, user_id int not null, sub text not null);
alter table vehicles add column if not exists plate text;
alter table vehicles add column if not exists tank int;
alter table users add column if not exists allow float8;
alter table odo add column if not exists level float8;
alter table odo add column if not exists at text;
alter table fills add column if not exists at text;
`;

// Postgres everywhere: DATABASE_URL in prod (Neon etc.), embedded PGlite in ./.data for local dev.
async function open() {
  if (process.env.DATABASE_URL) {
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
    await pool.query(SCHEMA);
    return (s, p) => pool.query(s, p).then((r) => r.rows);
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const d = new PGlite("./.data");
  await d.exec(SCHEMA);
  return (s, p) => d.query(s, p).then((r) => r.rows);
}

export async function q(sql, params = []) {
  globalThis.__q ||= open();
  return (await globalThis.__q)(sql, params);
}
