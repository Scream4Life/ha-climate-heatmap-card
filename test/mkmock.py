# raw.json = Ergebnis von ha_eval_template mit test/raw-template.jinja (echte Zustände, Format {entity: {s, a, d, ar}})
import json
raw=json.load(open('raw.json'))
floors={"eg":{"floor_id":"eg","name":"EG","level":0,"icon":None},"1_og":{"floor_id":"1_og","name":"1. OG","level":1,"icon":None},"dachgeschloss":{"floor_id":"dachgeschloss","name":"Dachgeschloss","level":2,"icon":None},"draussen":{"floor_id":"draussen","name":"Außen","level":0,"icon":"mdi:grass"}}
A=[("kuche","Küche","eg","mdi:fridge-outline","sensor.temperatur_sensor_kuche_temperature","sensor.temperatur_sensor_kuche_humidity"),
("buro","Büro","eg","mdi:chair-rolling","sensor.temperatur_buro_avg","sensor.office_air_monitor_humidity"),
("wohnzimmer","Wohnzimmer","eg","mdi:sofa","sensor.wohnzimmer_meter_pro_co2_d99c_temperatur","sensor.wohnzimmer_meter_pro_co2_d99c_luftfeuchtigkeit"),
("flur","Flur","eg","mdi:coat-rack","sensor.temperatur_sensor_flur_temperature","sensor.temperatur_sensor_flur_humidity"),
("gastewc","GästeWC","eg","mdi:paper-roll","sensor.temperatur_sensor_gastewc_temperature","sensor.temperatur_sensor_gastewc_humidity"),
("eingang","Eingang","eg","mdi:door-closed-lock",None,None),
("abstellraum","Abstellraum","eg","mdi:heating-coil","sensor.temperatur_abstellraum_temperature","sensor.temperatur_abstellraum_humidity"),
("badezimmer","Badezimmer","1_og","mdi:shower","sensor.temperatur_badezimmer_temperature","sensor.temperatur_badezimmer_humidity"),
("schlafzimmer","Schlafzimmer","1_og","mdi:bed","sensor.temperatur_schlafzimmer_avg","sensor.zhimi_de_335104843_mb3_relative_humidity_p_3_7"),
("kinderzimmer","Kinderzimmer","1_og","mdi:gamepad-variant","sensor.kinderzimmer_temperatur_avg","sensor.temperatur_kinderzimmer_humidity"),
("ankleidezimmer","Ankleidezimmer","1_og","mdi:dresser-outline","sensor.temperatur_ankleidezimmer_temperature","sensor.temperatur_ankleidezimmer_humidity"),
("dachboden","Dachboden","dachgeschloss","mdi:home-roof","sensor.temperatur_dachboden_temperature","sensor.temperatur_dachboden_humidity"),
("garage","Garage","draussen","mdi:garage","sensor.temperatur_sensor_garage_temperature","sensor.temperatur_sensor_garage_humidity"),
("garten","Garten","draussen","mdi:tree","sensor.openweathermap_temperatur","sensor.openweathermap_luftfeuchtigkeit"),
("pool","Pool","draussen","mdi:pool","sensor.pool_temperatur_ds18b20_temperature",None),
("poolhaus","Poolhaus","draussen","mdi:home-flood","sensor.temperatur_poolhaus_temperature",None),
("lager","Lager",None,None,None,None),("sicherheitszentrale","Sicherheitszentrale",None,"mdi:security",None,None),
("energie_zentrale","Energie Zentrale",None,"mdi:solar-power",None,None),("gerate","Geräte",None,"mdi:devices",None,None)]
areas={a[0]:{"area_id":a[0],"name":a[1],"floor_id":a[2],"icon":a[3],"temperature_entity_id":a[4],"humidity_entity_id":a[5]} for a in A}
states={};entities={};devices={}
for e,v in raw.items():
    states[e]={"entity_id":e,"state":v["s"],"attributes":v["a"]}
    d=v["d"]
    entities[e]={"entity_id":e,"device_id":d,"area_id":None if d else v["ar"]}
    if d: devices[d]={"id":d,"area_id":v["ar"]}
json.dump({"states":states,"entities":entities,"devices":devices,"areas":areas,"floors":floors},open('mock.json','w'))
print(len(states))
