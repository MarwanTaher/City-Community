-- Local demo identities only. Supabase migrations never create these users.
do $$
declare fixture record; uid uuid; addr text;
begin
 for fixture in select * from (values
 (1,'lender','Demo Lender','Neighborhood resident'),(2,'borrower','Demo Borrower','Weekend maker'),
 (3,'maker','Demo Maker','Furniture assembly'),(9,'pianist','Demo Pianist','Jazz pianist'),
 (6,'steward','Demo Steward','Community moderator'),(7,'reader','Demo Reader','Book collector'),
 (8,'customer','Demo Customer','Street gardener'),(11,'operator','Demo Operator','Platform operator')
 ) as f(id,handle,name,bio) loop
 uid:=gen_random_uuid(); addr:=fixture.handle||'@example.test';
 insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
 raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change,email_change_token_current,reauthentication_token)
 values('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',addr,
 extensions.crypt(gen_random_uuid()::text,extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}', '{}',now(),now(),'','','','','','');
 insert into auth.identities(id,provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
 values(gen_random_uuid(),uid::text,uid,jsonb_build_object('sub',uid,'email',addr,'email_verified',true),'email',now(),now(),now());
 insert into block.people(id,account,display_name,bio,operator) values(fixture.id,uid,fixture.name,fixture.bio,fixture.id=11);
 end loop;
end $$;
insert into block.communities(id,name,kind,parent) values(1,'Oakwood','Neighborhood',null),(2,'Maple Street','Street',1),(3,'Maple House','Building',2),(4,'Cedar House','Building',2);
select setval(pg_get_serial_sequence('block.communities','id'),4);
select setval(pg_get_serial_sequence('block.people','id'),100);
insert into block.members select id,1 from block.people union all select id,2 from block.people;
insert into block.members values(1,3),(2,3),(3,3),(7,4);
insert into block.organizations(id,display_name,bio,kind) values(4,'Demo Corner Café','Local café and hosting space','Venue'),(5,'Demo Music Studio','Local jazz performances','Performer'),(10,'Demo Workshop','Furniture assembly','Provider');
select setval(pg_get_serial_sequence('block.organizations','id'),10000);
insert into block.managers values(1,4,true),(2,4,false),(9,5,true),(3,10,true);
insert into block.org_groups select id,1 from block.organizations union all select id,2 from block.organizations;
insert into block.services(org,name,details) values(4,'Courtyard hosting','An intimate venue for local performances.'),(5,'Live jazz','Solo piano sets.'),(10,'Shelf fitting','Indoor shelf installation.');
