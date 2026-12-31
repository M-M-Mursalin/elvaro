-- Defaults. Timings are estimates read from the 19 s reference video.
insert into public.site_settings (id) values (true) on conflict do nothing;
insert into public.theme (id) values (true) on conflict do nothing;
insert into public.animation_settings (key, duration_ms, easing) values
 ('intro_unzip',1000,'power2.inOut'), ('camera_move',900,'power3.inOut'),
 ('curtain_close',500,'power2.in'), ('curtain_hold',400,'none'),
 ('curtain_open',600,'power2.out'), ('product_spin',1000,'power1.inOut'),
 ('product_enter',500,'power2.out'), ('hover',200,'power1.out'),
 ('scene_transition',800,'power2.inOut'), ('page_transition',400,'power1.inOut')
on conflict do nothing;
with e as (
  insert into public.environments (name, slug, is_entry) values ('Main showroom','main',true)
  on conflict (slug) do nothing returning id)
insert into public.camera_stops (environment_id,name,pos_x,pos_y,pos_z,target_x,target_y,target_z,is_default)
select id,'Entrance',0,1.6,7,0,1.4,0,true from e;
insert into public.pages (title, slug, is_home) values ('Home','home',true) on conflict do nothing;
-- starter showroom layout (edit or delete in the admin)
insert into public.bays (environment_id, name, pos_x, pos_z, rotation_y, width, sort_order)
select e.id, v.name, v.x, v.z, v.r, 2.6, v.o from public.environments e,
 (values ('Left 1',-3.9,2,90,0), ('Right 1',3.9,2,-90,1), ('Left 2',-3.9,-1.2,90,2),
         ('Right 2',3.9,-1.2,-90,3), ('Left 3',-3.9,-4.4,90,4), ('Right 3',3.9,-4.4,-90,5)) v(name,x,z,r,o)
where e.slug = 'main' and not exists (select 1 from public.bays b where b.environment_id = e.id);

