// The sounds the race may play, by name: a file that is not named here is never read, kept or played. They come from the player's own copy (data/wavs/22K) and stay on their computer; none is in this project.
// Left out on purpose: the music (data/wavs/Music and its entries in Sounds.map), the fanfare of the last lap and of the finish (gaig039), the monks' chant, the announcers, and the sounds of the menus.
export const BRUITAGES = `
amb_bg_ship_loop amb_city_aquil_loop amb_conveyor_loop amb_crane_winch_03 amb_crowd_bazaar_loop amb_crowd_big_loop amb_deathstar_loop amb_earthquake_loop amb_generator_hum_loop amb_jungle_a_loop
amb_jungle_mix_loop amb_lava_bubbl_loop amb_lava_flow_loop amb_machine_loop amb_peko_b amb_pumpfact_loop amb_refinery_loop amb_sandcrawler_loop amb_signal_horn_02 amb_sketto_b amb_surf_loop
amb_tunneltram_loop amb_underwater_loop amb_volcano_loop amb_waterpipe_loop amb_wfalls_far_loop amb_wfalls_near_loop amb_wind_howling_loop amb_wind_tat_a_loop flame_burst_01 flapping_flags_loop
glacier_rumble lake_ignite passby_bigship_loop1 thunder_07 vox_mott_growl_01 vox_mott_growl_loop vox_pdroid_b1 vox_pdroid_b2 vox_pdroid_d1 vox_pdroid_d2 vox_pdroid_h1 vox_pdroid_h2 vox_pdroid_i1
vox_pdroid_i2 vox_pdroid_i3 vox_tusken_echo1 welding_torch_a welding_torch_b welding_torch_loop crash_firey_a crash_firey_b crash_firey_c crash_gate crash_ice crash_jungle_a crash_jungle_b
crash_metal_med1 crash_metal_med2 crash_rock crash_wood explo_gas_01 explo_gas_02 explo_gas_03 impact_mellow impact_meteor_fall_01 impact_snow surface_water_loop beeps_misc_a beeps_misc_b beeps_misc_c
buzzer_misc_t_loop klaxon1_loop klaxon2_loop klaxon3_loop start_beep switch_misc_t1 switch_misc_t2 antigravity_exit asteroid_beam_loop asteroid_beam_start poof1 poof2 poof3 poof4 vacuum_tunnel_enter
weapon_tusken_gun whoosh_4501 whoosh_4704 whoosh_4802 whoosh_4803 whoosh_4804 whoosh_4901 whoosh_4902 whoosh_5001 whoosh_5102 pod_ani_shift5 pod_ani_thrusters_a pod_ani_thrusters_b
pod_binder_activate_a pod_binder_start_b pod_binder_steady_loop pod_chop_a_loop pod_chop_b_loop pod_jet_steady_loop pod_slide_down pod_slide_up pod_steady_hi_a_loop pod_steady_hi_b_loop
pod_steady_lo_c_loop pod_varipitch_d_loop pod_airbrakes_off pod_airbrakes_on pod_ani_flaps_a pod_ani_flaps_b pod_cockpit_alarm_loop pod_coolant_spray_loop pod_coolant_spray_on pod_flamethrower_loop
pod_flamethrower_on pod_flare_fire pod_switch_a pod_switch_b pod_wizby1 pod_wizby2 pod_wizby3 pod_ani_buzzy_b_loop pod_chop_a_combo_loop pod_chop_b_combo_loop pod_maw_slow_loop pod_varispeed_comb_loop
`.trim().split(/\s+/).map(n => `sfx_${n}.wav`);
// What the pilots say in a race: two letters for the one who speaks, in the order of the 23 competitors, and a number.
export const PILOTES = 'as tp sb rt ab mh ar ws mg ee db gg ch em nk bb br om fs bq sp td bn'.split(' ');
const REPLIQUE = new RegExp(`^(${PILOTES.join('|')})sp0(0[1-9]|1\\d|2[0-5])a?\\.wav$`), CONNUS = new Set(BRUITAGES);
export const allowed = name => { const n = name.toLowerCase(); return CONNUS.has(n) || REPLIQUE.test(n); };
export const MAP = 'sounds.map';
// Sounds.map: one file per line, its number is its rank; LOOP after it when it repeats.
export function readSounds(bytes) { return new TextDecoder('latin1').decode(bytes).split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#') && !/^(num|end)/i.test(l)).map(l => { const [name, loop] = l.split(/\s+/); return { name: name.toLowerCase(), loop: /^loop$/i.test(loop || '') }; }); }
// The numbers the game itself treats as music: refused even if a file of that name were allowed.
export const musical = id => id > 0x8d && id < 0xa6 || id === 0x21 || id === 0x22;
