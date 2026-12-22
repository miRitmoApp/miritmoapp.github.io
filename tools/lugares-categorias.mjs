// De la rama de Overture Maps («food_and_drink>restaurant>pizza_restaurant») a la categoría de Ritmo («comida»), y cuánto cuenta.
// El peso es lo normal que es pagar allí con el móvil: en un bar se paga a diario (1) y en una consultoría casi nunca (0.15).
// Así, si hay un bar y tres consultorías que se llaman «Origen», manda el bar. Se prueban en orden y vale la primera que encaje.
const RULES = [
  // Excepciones dentro de ramas más grandes
  ['regalos', 1, /flowers_and_gifts_store|souvenir_store|party_supply_store|gift_basket/],
  ['compras', 1, /tobacco_shop|smoke_and_vape|flea_market|kiosk|bike_repair|shoe_repair|tailor|sewing_and_alter|jewelry_repair|watch_repair|mobile_phone_repair/],
  ['salud', 1, /vitamin_and_supplement|health_food_store|herb_and_spice_store|pharmacy_and_drug_store|eyewear_store|orthopedic_shoe|hearing_aid/],
  ['salud', 0.6, /medical_supply_store|veterinar|animal_hospital/],
  ['ocio', 1, /video_game|lottery|betting|casino|dance_club|nightlife|night_club|hookah_bar|karaoke|internet_cafe|kids_recreation/],
  ['transporte', 1, /car_wash|car_rental|vehicle_rental|motorcycle_rental|scooter_rental|taxi|ride_sharing|parking|fueling_station|gas_station|ev_charging|car_sharing|bike_sharing/],
  ['transporte', 0.6, /driving_school|vehicle_parts_store|motor_vehicle_inspection|car_inspection|towing/],
  ['transporte', 0.4, /vehicle_dealer|auto_company|auto_manufacturer/],
  ['compras', 0.4, /printing_service|photography_service|computer_repair|electronics_repair|it_service_and_computer/],
  ['casa', 1, /laundry_service|laundromat|dry_clean|appliance_repair|furniture_reupholstery/],
  // Ramas enteras
  ['comida', 0.6, />(irish_)?pub$|cocktail_bar|gay_bar|piano_bar/], // muchos «pub» de la lista son bares normales
  ['comida', 1, /^food_and_drink|^shopping>(food_and_beverage_store|convenience_store|warehouse_club|superstore|market)|food_service|caterer|food_delivery/],
  ['comida', 0.3, /winery|brewery|distillery|food_beverage|food_products|(meat|seafood|wine|produce|beer)_wholesaler|wholesale_grocer|restaurant_wholesale/],
  ['casa', 1, /hardware_home_and_garden_store/],
  ['compras', 1, /^shopping|animal_or_pet_service/],
  ['salud', 1, /personal_or_beauty_service|wellness_service|>(gym|fitness_\w+|yoga_studio|pilates_studio|gymnastics_center|boxing_gym|boxing_class|boot_camp|crossfit\w*|cycling_studio|barre\w*)(>|$)/],
  ['ocio', 0.4, /sport_or_fitness_facility$/],
  ['salud', 0.5, /^health_care/],
  ['transporte', 0.1, /public_transit_facility|(train|metro|bus|tram|light_rail)_(station|stop)|>airport/], // allí se paga a la compañía, no a la parada
  ['transporte', 1, /ground_transport|air_transport|water_transport/],
  ['transporte', 0.6, /vehicle_service|automotive/],
  ['ocio', 0.15, /holiday_rental|vacation_rental|private_lodging|cottage|country_house|cabin|service_apartment|self_catering/], // se pagan al reservar
  ['ocio', 0.7, /^lodging|travel_service/],
  ['ocio', 0.15, /^arts_and_entertainment>(spiritual|event_venue)|sport_team|sport_league|recreational_trail|sports_and_recreation>park|historic_site|cultural_center|memorial/],
  ['ocio', 1, /^arts_and_entertainment|^sports_and_recreation/],
  ['casa', 0.3, /home_service|utility|telecommunications|internet_service|storage_facility|furniture/],
  ['casa', 0.15, /building_or_construction|real_estate|housing_or_property|insurance|home_developer/],
  ['otros', 0.02, /^geographic_entities|public_facility|place_of_worship/],
];

/** { cat, weight } de una rama de Overture, o null si no trae ninguna. */
export function categoryOf(path) {
  const p = String(path || '').trim();
  if (!p) return null;
  const r = RULES.find(([, , re]) => re.test(p));
  return r ? { cat: r[0], weight: r[1] } : { cat: 'otros', weight: 0.15 };
}
