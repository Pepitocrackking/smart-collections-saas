-- Se ejecuta una vez al crear el volumen, como superusuario `postgres`.
-- `app` imita al rol propietario de Neon (`neondb_owner`): NO es superusuario, pero puede crear
-- roles y tiene BYPASSRLS. La app y las migraciones se conectan con él; pgTAP, con `postgres`.
create role app login password 'app' createrole createdb bypassrls;
create database smartcollections owner app;
\c smartcollections
create schema if not exists tap;
create extension if not exists pgtap with schema tap;
grant usage on schema tap to public;
