import { collection, doc, getDocs, limit, query, writeBatch } from 'firebase/firestore';
import { requireDb } from '@/lib/firebase';
import { DEFAULT_STORE_SETTINGS } from '@/contexts/StoreSettingsContext';

export const DEFAULT_UNITS = [
  { id: 'kg', code: 'kg', name_en: 'Kilogram', name_ta: 'கிலோ', base_unit_code: 'kg', conversion_factor: 1, allow_decimal: true },
  { id: 'g', code: 'g', name_en: 'Gram', name_ta: 'கிராம்', base_unit_code: 'g', conversion_factor: 1, allow_decimal: false },
  { id: 'l', code: 'l', name_en: 'Litre', name_ta: 'லிட்டர்', base_unit_code: 'l', conversion_factor: 1, allow_decimal: true },
  { id: 'ml', code: 'ml', name_en: 'Millilitre', name_ta: 'மில்லி', base_unit_code: 'ml', conversion_factor: 1, allow_decimal: false },
  { id: 'piece', code: 'piece', name_en: 'Piece', name_ta: 'எண்ணம்', base_unit_code: 'piece', conversion_factor: 1, allow_decimal: false },
  { id: 'packet', code: 'packet', name_en: 'Packet', name_ta: 'பாக்கெட்', base_unit_code: 'packet', conversion_factor: 1, allow_decimal: false },
  { id: 'box', code: 'box', name_en: 'Box', name_ta: 'பெட்டி', base_unit_code: 'box', conversion_factor: 1, allow_decimal: false },
  { id: 'bundle', code: 'bundle', name_en: 'Bundle', name_ta: 'கட்டு', base_unit_code: 'bundle', conversion_factor: 1, allow_decimal: false },
  { id: 'dozen', code: 'dozen', name_en: 'Dozen', name_ta: 'டஜன்', base_unit_code: 'dozen', conversion_factor: 1, allow_decimal: false },
] as const;

const SEED_CATEGORIES = [
  { id: 'cat-vegetables', name_en: 'Vegetables', name_ta: 'காய்கறிகள்', slug: 'vegetables', description: 'Fresh farm vegetables picked daily for Sivakasi homes', sort_order: 1 },
  { id: 'cat-rice-grains', name_en: 'Rice & Grains', name_ta: 'அரிசி & தானியங்கள்', slug: 'rice-and-grains', description: 'Ponni, Sona Masoori, Idli Rice, Wheat, Rava & Flours', sort_order: 2 },
  { id: 'cat-dals-pulses', name_en: 'Dals & Pulses', name_ta: 'பருப்பு வகைகள்', slug: 'dals-and-pulses', description: 'Toor dal, Urad dal, Moong dal, Chana dal and daily pulses', sort_order: 3 },
  { id: 'cat-spices-masalas', name_en: 'Spices & Masalas', name_ta: 'மசாலா & நறுமணப் பொருட்கள்', slug: 'spices-and-masalas', description: 'Pure South Indian spices, turmeric, chilli & masala powders', sort_order: 4 },
  { id: 'cat-grocery-essentials', name_en: 'Grocery Essentials', name_ta: 'மளிகை பொருட்கள்', slug: 'grocery-essentials', description: 'Cooking oils, salt, sugar, jaggery, tea & filter coffee', sort_order: 5 },
  { id: 'cat-personal-care', name_en: 'Personal Care', name_ta: 'தனிநபர் பராமரிப்பு', slug: 'personal-care', description: 'Soaps, shampoos, toothpaste & everyday care', sort_order: 6 },
  { id: 'cat-household', name_en: 'Household Products', name_ta: 'வீட்டு உபயோகப் பொருட்கள்', slug: 'household-products', description: 'Detergents, dishwash liquids & home cleaning essentials', sort_order: 7 },
];

const SEED_DELIVERY_AREAS = [
  { id: 'area-sivakasi-town', area_name: 'Sivakasi Town / Main Bazaar', area_name_ta: 'சிவகாசி டவுன் / மெயின் பஜார்', pincode: '626123', delivery_fee: 15, min_order_amount: 150, free_delivery_threshold: 400, estimated_time_minutes: 30, max_distance_km: 2.5, is_active: true },
  { id: 'area-thiruthangal', area_name: 'Thiruthangal', area_name_ta: 'திருத்தங்கல்', pincode: '626130', delivery_fee: 25, min_order_amount: 200, free_delivery_threshold: 500, estimated_time_minutes: 45, max_distance_km: 5.0, is_active: true },
  { id: 'area-viswanatham', area_name: 'Viswanatham', area_name_ta: 'விஸ்வநாதம்', pincode: '626123', delivery_fee: 20, min_order_amount: 150, free_delivery_threshold: 450, estimated_time_minutes: 35, max_distance_km: 3.5, is_active: true },
  { id: 'area-psr-nagar', area_name: 'P.S.R. Nagar & Police Colony', area_name_ta: 'பி.எஸ்.ஆர் நகர் & போலீஸ் காலனி', pincode: '626123', delivery_fee: 20, min_order_amount: 150, free_delivery_threshold: 450, estimated_time_minutes: 35, max_distance_km: 3.0, is_active: true },
  { id: 'area-reserve-line', area_name: 'Reserve Line', area_name_ta: 'ரிசர்வ் லைன்', pincode: '626123', delivery_fee: 20, min_order_amount: 150, free_delivery_threshold: 500, estimated_time_minutes: 40, max_distance_km: 4.0, is_active: true },
  { id: 'area-satchiyapuram', area_name: 'Satchiyapuram', area_name_ta: 'சாட்சியபுரம்', pincode: '626124', delivery_fee: 25, min_order_amount: 200, free_delivery_threshold: 550, estimated_time_minutes: 45, max_distance_km: 5.5, is_active: true },
  { id: 'area-anuppankulam', area_name: 'Anuppankulam', area_name_ta: 'அனுப்பங்குளம்', pincode: '626189', delivery_fee: 30, min_order_amount: 250, free_delivery_threshold: 600, estimated_time_minutes: 50, max_distance_km: 6.5, is_active: true },
];

// Carefully curated South Indian grocery & vegetable items (NO fruits!)
const SEED_PRODUCTS = [
  { slug: 'nattu-tomato', cat: 'cat-vegetables', sku: 'VEG-001', barcode: '8901001001', name_en: 'Nattu Tomato', name_ta: 'நாட்டு தக்காளி', sell: 'kg', stock: 'g', ratio: 1000, cost: 28, price: 38, mrp: 45, min: 5000, init: 45000, dec: true, feat: true, aliases: ['Tomato', 'தக்காளி', 'Thakkali', 'Thakali', 'Thakkalli', 'Nattu Thakkali'] },
  { slug: 'bellary-onion', cat: 'cat-vegetables', sku: 'VEG-002', barcode: '8901001002', name_en: 'Big Onion (Bellary)', name_ta: 'பெரிய வெங்காயம்', sell: 'kg', stock: 'g', ratio: 1000, cost: 32, price: 44, mrp: 52, min: 8000, init: 60000, dec: true, feat: true, aliases: ['Onion', 'Vengayam', 'Periya Vengayam', 'Bellary', 'வெங்காயம்', 'Venkayam'] },
  { slug: 'small-onion-shallots', cat: 'cat-vegetables', sku: 'VEG-003', barcode: '8901001003', name_en: 'Small Onion (Shallots)', name_ta: 'சின்ன வெங்காயம்', sell: 'kg', stock: 'g', ratio: 1000, cost: 65, price: 85, mrp: 95, min: 4000, init: 25000, dec: true, feat: true, aliases: ['Chinna Vengayam', 'Sambar Onion', 'Shallots', 'சின்ன வெங்காயம்'] },
  { slug: 'potato', cat: 'cat-vegetables', sku: 'VEG-004', barcode: '8901001004', name_en: 'Potato', name_ta: 'உருளைக்கிழங்கு', sell: 'kg', stock: 'g', ratio: 1000, cost: 30, price: 42, mrp: 48, min: 5000, init: 40000, dec: true, feat: true, aliases: ['Urulai', 'Urulaikizhangu', 'Urulai Kilangu', 'உருளைக்கிழங்கு', 'Potato'] },
  { slug: 'brinjal', cat: 'cat-vegetables', sku: 'VEG-005', barcode: '8901001005', name_en: 'Fresh Brinjal', name_ta: 'கத்திரிக்காய்', sell: 'kg', stock: 'g', ratio: 1000, cost: 34, price: 48, mrp: 55, min: 3000, init: 18000, dec: true, feat: false, aliases: ['Brinjal', 'Eggplant', 'Kathirikai', 'Kathirikkai', 'கத்திரிக்காய்'] },
  { slug: 'drumstick', cat: 'cat-vegetables', sku: 'VEG-006', barcode: '8901001006', name_en: 'Drumstick', name_ta: 'முருங்கைக்காய்', sell: 'kg', stock: 'g', ratio: 1000, cost: 48, price: 68, mrp: 78, min: 2000, init: 12000, dec: true, feat: false, aliases: ['Murungakkai', 'Murungai', 'Moringa', 'முருங்கைக்காய்'] },
  { slug: 'carrot', cat: 'cat-vegetables', sku: 'VEG-007', barcode: '8901001007', name_en: 'Ooty Carrot', name_ta: 'கேரட்', sell: 'kg', stock: 'g', ratio: 1000, cost: 45, price: 62, mrp: 70, min: 3000, init: 22000, dec: true, feat: true, aliases: ['Carrot', 'கேரட்', 'Kerat'] },
  { slug: 'green-beans', cat: 'cat-vegetables', sku: 'VEG-008', barcode: '8901001008', name_en: 'French Beans', name_ta: 'பீன்ஸ்', sell: 'kg', stock: 'g', ratio: 1000, cost: 52, price: 72, mrp: 82, min: 2000, init: 14000, dec: true, feat: false, aliases: ['Beans', 'பீன்ஸ்', 'Beens'] },
  { slug: 'cabbage', cat: 'cat-vegetables', sku: 'VEG-009', barcode: '8901001009', name_en: 'Cabbage', name_ta: 'முட்டைக்கோஸ்', sell: 'kg', stock: 'g', ratio: 1000, cost: 22, price: 34, mrp: 40, min: 3000, init: 20000, dec: true, feat: false, aliases: ['Cabbage', 'Muttaikose', 'Muttai Kose', 'முட்டைக்கோஸ்'] },
  { slug: 'cauliflower', cat: 'cat-vegetables', sku: 'VEG-010', barcode: '8901001010', name_en: 'Cauliflower', name_ta: 'காலிஃபிளவர்', sell: 'piece', stock: 'piece', ratio: 1, cost: 24, price: 36, mrp: 45, min: 5, init: 25, dec: false, feat: false, aliases: ['Cauliflower', 'காலிஃபிளவர்', 'Gobi', 'Cauli'] },
  { slug: 'green-chilli', cat: 'cat-vegetables', sku: 'VEG-011', barcode: '8901001011', name_en: 'Green Chilli', name_ta: 'பச்சை மிளகாய்', sell: 'kg', stock: 'g', ratio: 1000, cost: 48, price: 68, mrp: 80, min: 1500, init: 10000, dec: true, feat: false, aliases: ['Pachai Milagai', 'Pacha Milagai', 'Milagai', 'Green Chilli', 'பச்சை மிளகாய்'] },
  { slug: 'ginger', cat: 'cat-vegetables', sku: 'VEG-012', barcode: '8901001012', name_en: 'Fresh Ginger', name_ta: 'இஞ்சி', sell: 'kg', stock: 'g', ratio: 1000, cost: 95, price: 130, mrp: 150, min: 1500, init: 9000, dec: true, feat: false, aliases: ['Ginger', 'Inji', 'இஞ்சி'] },
  { slug: 'garlic', cat: 'cat-vegetables', sku: 'VEG-013', barcode: '8901001013', name_en: 'Country Garlic', name_ta: 'பூண்டு', sell: 'kg', stock: 'g', ratio: 1000, cost: 160, price: 210, mrp: 240, min: 2000, init: 15000, dec: true, feat: true, aliases: ['Garlic', 'Poondu', 'Nattu Poondu', 'பூண்டு'] },
  { slug: 'coriander-leaves', cat: 'cat-vegetables', sku: 'VEG-014', barcode: '8901001014', name_en: 'Coriander Leaves Bundle', name_ta: 'கொத்தமல்லி தழை', sell: 'bundle', stock: 'bundle', ratio: 1, cost: 8, price: 15, mrp: 20, min: 10, init: 40, dec: false, feat: false, aliases: ['Kothamalli', 'Kothamalli Thazhai', 'Coriander Leaves', 'கொத்தமல்லி'] },
  { slug: 'ponni-boiled-rice', cat: 'cat-rice-grains', sku: 'RIC-001', barcode: '8901002001', name_en: 'Thanjavur Ponni Boiled Rice', name_ta: 'தஞ்சாவூர் பொன்னி புழுங்கல் அரிசி', sell: 'kg', stock: 'kg', ratio: 1, cost: 52, price: 64, mrp: 72, min: 25, init: 250, dec: true, feat: true, aliases: ['Ponni Rice', 'Arisi', 'Puzhungal Arisi', 'Ponni Arisi', 'அரிசி', 'பொன்னி அரிசி'] },
  { slug: 'sona-masoori-raw-rice', cat: 'cat-rice-grains', sku: 'RIC-002', barcode: '8901002002', name_en: 'Sona Masoori Raw Rice', name_ta: 'சோனா மசூரி பச்சரிசி', sell: 'kg', stock: 'kg', ratio: 1, cost: 56, price: 68, mrp: 76, min: 20, init: 180, dec: true, feat: false, aliases: ['Pacharisi', 'Raw Rice', 'Sona Masoori', 'பச்சரிசி'] },
  { slug: 'idli-rice', cat: 'cat-rice-grains', sku: 'RIC-003', barcode: '8901002003', name_en: 'Salem Idli Rice', name_ta: 'இட்லி அரிசி', sell: 'kg', stock: 'kg', ratio: 1, cost: 44, price: 54, mrp: 60, min: 20, init: 160, dec: true, feat: true, aliases: ['Idli Arisi', 'Idli Rice', 'இட்லி அரிசி'] },
  { slug: 'whole-wheat', cat: 'cat-rice-grains', sku: 'RIC-004', barcode: '8901002004', name_en: 'Samba Whole Wheat', name_ta: 'சம்பா கோதுமை', sell: 'kg', stock: 'kg', ratio: 1, cost: 40, price: 50, mrp: 56, min: 15, init: 80, dec: true, feat: false, aliases: ['Wheat', 'Godhumai', 'Gothumai', 'கோதுமை'] },
  { slug: 'wheat-flour-atta', cat: 'cat-rice-grains', sku: 'RIC-005', barcode: '8901002005', name_en: 'Whole Wheat Flour (Atta) 1kg', name_ta: 'கோதுமை மாவு 1 கிலோ', sell: 'packet', stock: 'packet', ratio: 1, cost: 46, price: 58, mrp: 65, min: 10, init: 45, dec: false, feat: false, aliases: ['Atta', 'Godhumai Maavu', 'Wheat Flour', 'கோதுமை மாவு'] },
  { slug: 'bombay-rava', cat: 'cat-rice-grains', sku: 'RIC-006', barcode: '8901002006', name_en: 'Roasted Bombay Rava', name_ta: 'ரவை', sell: 'kg', stock: 'g', ratio: 1000, cost: 42, price: 54, mrp: 62, min: 5000, init: 35000, dec: true, feat: false, aliases: ['Rava', 'Ravai', 'Sooji', 'Suji', 'ரவை'] },
  { slug: 'maida-flour', cat: 'cat-rice-grains', sku: 'RIC-007', barcode: '8901002007', name_en: 'Refined Maida Flour', name_ta: 'மைதா மாவு', sell: 'kg', stock: 'g', ratio: 1000, cost: 38, price: 48, mrp: 54, min: 5000, init: 30000, dec: true, feat: false, aliases: ['Maida', 'Maavu', 'மைதா'] },
  { slug: 'toor-dal', cat: 'cat-dals-pulses', sku: 'DAL-001', barcode: '8901003001', name_en: 'Premium Toor Dal', name_ta: 'துவரம் பருப்பு', sell: 'kg', stock: 'g', ratio: 1000, cost: 132, price: 162, mrp: 180, min: 10000, init: 75000, dec: true, feat: true, aliases: ['Toor Dal', 'Thuvaram Paruppu', 'Thuvara Paruppu', 'Paruppu', 'Sambar Paruppu', 'துவரம் பருப்பு'] },
  { slug: 'urad-dal', cat: 'cat-dals-pulses', sku: 'DAL-002', barcode: '8901003002', name_en: 'Whole White Urad Dal', name_ta: 'உளுத்தம் பருப்பு', sell: 'kg', stock: 'g', ratio: 1000, cost: 128, price: 156, mrp: 175, min: 8000, init: 60000, dec: true, feat: true, aliases: ['Urad Dal', 'Ulundhu', 'Ulutham Paruppu', 'Idli Ulundhu', 'உளுத்தம் பருப்பு'] },
  { slug: 'moong-dal', cat: 'cat-dals-pulses', sku: 'DAL-003', barcode: '8901003003', name_en: 'Yellow Moong Dal', name_ta: 'பாசிப்பருப்பு', sell: 'kg', stock: 'g', ratio: 1000, cost: 108, price: 134, mrp: 150, min: 5000, init: 45000, dec: true, feat: false, aliases: ['Moong Dal', 'Pasi Paruppu', 'Paasi Paruppu', 'Pasi Parupu', 'பாசிப்பருப்பு'] },
  { slug: 'chana-dal', cat: 'cat-dals-pulses', sku: 'DAL-004', barcode: '8901003004', name_en: 'Bengal Gram Chana Dal', name_ta: 'கடலைப்பருப்பு', sell: 'kg', stock: 'g', ratio: 1000, cost: 82, price: 104, mrp: 118, min: 5000, init: 40000, dec: true, feat: false, aliases: ['Chana Dal', 'Kadalai Paruppu', 'Kadala Paruppu', 'கடலைப்பருப்பு'] },
  { slug: 'masoor-dal', cat: 'cat-dals-pulses', sku: 'DAL-005', barcode: '8901003005', name_en: 'Red Masoor Dal', name_ta: 'மைசூர் பருப்பு', sell: 'kg', stock: 'g', ratio: 1000, cost: 92, price: 115, mrp: 130, min: 3000, init: 25000, dec: true, feat: false, aliases: ['Masoor Dal', 'Mysore Paruppu', 'மைசூர் பருப்பு'] },
  { slug: 'turmeric-powder', cat: 'cat-spices-masalas', sku: 'SPC-001', barcode: '8901004001', name_en: 'Erode Turmeric Powder 200g', name_ta: 'மஞ்சள் தூள் 200கி', sell: 'packet', stock: 'packet', ratio: 1, cost: 36, price: 48, mrp: 55, min: 10, init: 60, dec: false, feat: true, aliases: ['Turmeric', 'Manjal Thool', 'Manjal Podi', 'மஞ்சள் தூள்'] },
  { slug: 'chilli-powder', cat: 'cat-spices-masalas', sku: 'SPC-002', barcode: '8901004002', name_en: 'Pure Red Chilli Powder 200g', name_ta: 'மிளகாய் தூள் 200கி', sell: 'packet', stock: 'packet', ratio: 1, cost: 54, price: 72, mrp: 82, min: 10, init: 55, dec: false, feat: true, aliases: ['Chilli Powder', 'Milagai Thool', 'Milagai Podi', 'மிளகாய் தூள்'] },
  { slug: 'coriander-powder', cat: 'cat-spices-masalas', sku: 'SPC-003', barcode: '8901004003', name_en: 'Coriander Powder (Dhaniya) 200g', name_ta: 'மல்லி தூள் 200கி', sell: 'packet', stock: 'packet', ratio: 1, cost: 38, price: 50, mrp: 58, min: 10, init: 50, dec: false, feat: false, aliases: ['Coriander Powder', 'Malli Thool', 'Dhaniya Powder', 'மல்லி தூள்'] },
  { slug: 'jeera-cumin', cat: 'cat-spices-masalas', sku: 'SPC-004', barcode: '8901004004', name_en: 'Cumin Seeds (Jeera)', name_ta: 'சீரகம்', sell: 'kg', stock: 'g', ratio: 1000, cost: 320, price: 420, mrp: 460, min: 2000, init: 12000, dec: true, feat: false, aliases: ['Jeera', 'Cumin', 'Seeragam', 'Jeeragam', 'சீரகம்'] },
  { slug: 'dhaniya-seeds', cat: 'cat-spices-masalas', sku: 'SPC-005', barcode: '8901004005', name_en: 'Coriander Seeds (Dhaniya)', name_ta: 'கொத்தமல்லி விதை', sell: 'kg', stock: 'g', ratio: 1000, cost: 135, price: 175, mrp: 195, min: 2000, init: 14000, dec: true, feat: false, aliases: ['Dhaniya', 'Kothamalli Vithai', 'Varamalli', 'கொத்தமல்லி விதை'] },
  { slug: 'black-pepper', cat: 'cat-spices-masalas', sku: 'SPC-006', barcode: '8901004006', name_en: 'Malabar Black Pepper', name_ta: 'மிளகு', sell: 'kg', stock: 'g', ratio: 1000, cost: 580, price: 740, mrp: 820, min: 1000, init: 6000, dec: true, feat: false, aliases: ['Pepper', 'Milagu', 'Kurumilagu', 'மிளகு'] },
  { slug: 'mustard-seeds', cat: 'cat-spices-masalas', sku: 'SPC-007', barcode: '8901004007', name_en: 'Small Mustard Seeds', name_ta: 'கடுகு', sell: 'kg', stock: 'g', ratio: 1000, cost: 90, price: 120, mrp: 135, min: 2000, init: 15000, dec: true, feat: false, aliases: ['Mustard', 'Kadugu', 'கடுகு'] },
  { slug: 'gingelly-oil', cat: 'cat-grocery-essentials', sku: 'GRC-001', barcode: '8901005001', name_en: 'Pure Gingelly Oil (Sesame) 1L', name_ta: 'நல்லெண்ணெய் 1 லிட்டர்', sell: 'l', stock: 'l', ratio: 1, cost: 295, price: 345, mrp: 380, min: 8, init: 42, dec: true, feat: true, aliases: ['Gingelly Oil', 'Sesame Oil', 'Nallennai', 'Nalla Ennai', 'நல்லெண்ணெய்'] },
  { slug: 'sunflower-oil', cat: 'cat-grocery-essentials', sku: 'GRC-002', barcode: '8901005002', name_en: 'Refined Sunflower Oil 1L Pouch', name_ta: 'சூரியகாந்தி எண்ணெய் 1L', sell: 'packet', stock: 'packet', ratio: 1, cost: 118, price: 138, mrp: 155, min: 12, init: 80, dec: false, feat: true, aliases: ['Sunflower Oil', 'Sooriyakanthi Ennai', 'Cooking Oil', 'சமையல் எண்ணெய்'] },
  { slug: 'crystal-salt', cat: 'cat-grocery-essentials', sku: 'GRC-003', barcode: '8901005003', name_en: 'Iodized Crystal Salt 1kg', name_ta: 'கல் உப்பு 1 கிலோ', sell: 'packet', stock: 'packet', ratio: 1, cost: 14, price: 22, mrp: 25, min: 15, init: 70, dec: false, feat: false, aliases: ['Salt', 'Uppu', 'Kal Uppu', 'கல் உப்பு'] },
  { slug: 'cane-sugar', cat: 'cat-grocery-essentials', sku: 'GRC-004', barcode: '8901005004', name_en: 'White Cane Sugar', name_ta: 'சர்க்கரை', sell: 'kg', stock: 'g', ratio: 1000, cost: 40, price: 48, mrp: 54, min: 10000, init: 70000, dec: true, feat: false, aliases: ['Sugar', 'Sakkarai', 'Cheeni', 'சர்க்கரை'] },
  { slug: 'herbal-bath-soap', cat: 'cat-personal-care', sku: 'PRC-001', barcode: '8901006001', name_en: 'Herbal Bath Soap 125g', name_ta: 'குளியல் சோப்பு 125கி', sell: 'piece', stock: 'piece', ratio: 1, cost: 28, price: 38, mrp: 42, min: 12, init: 65, dec: false, feat: false, aliases: ['Soap', 'Bath Soap', 'Kuliyal Soap', 'சோப்பு'] },
  { slug: 'daily-shampoo-180ml', cat: 'cat-personal-care', sku: 'PRC-002', barcode: '8901006002', name_en: 'Anti-Dandruff Shampoo 180ml', name_ta: 'ஷாம்பு 180மி.லி', sell: 'piece', stock: 'piece', ratio: 1, cost: 105, price: 135, mrp: 150, min: 6, init: 30, dec: false, feat: false, aliases: ['Shampoo', 'ஷாம்பு'] },
  { slug: 'herbal-toothpaste-150g', cat: 'cat-personal-care', sku: 'PRC-003', barcode: '8901006003', name_en: 'Herbal Toothpaste 150g', name_ta: 'பற்பசை 150கி', sell: 'piece', stock: 'piece', ratio: 1, cost: 64, price: 85, mrp: 95, min: 8, init: 36, dec: false, feat: false, aliases: ['Toothpaste', 'Paste', 'Parpasai', 'பற்பசை'] },
  { slug: 'soft-toothbrush', cat: 'cat-personal-care', sku: 'PRC-004', barcode: '8901006004', name_en: 'Soft Bristle Toothbrush', name_ta: 'பல் துலக்கி', sell: 'piece', stock: 'piece', ratio: 1, cost: 18, price: 28, mrp: 35, min: 10, init: 45, dec: false, feat: false, aliases: ['Toothbrush', 'Brush', 'பல் துலக்கி'] },
  { slug: 'detergent-powder-1kg', cat: 'cat-household', sku: 'HSE-001', barcode: '8901007001', name_en: 'Washing Detergent Powder 1kg', name_ta: 'சலவை தூள் 1 கிலோ', sell: 'packet', stock: 'packet', ratio: 1, cost: 78, price: 105, mrp: 120, min: 8, init: 40, dec: false, feat: true, aliases: ['Detergent', 'Washing Powder', 'Surf', 'Salavai Thool', 'சலவை தூள்'] },
  { slug: 'dishwash-liquid-500ml', cat: 'cat-household', sku: 'HSE-002', barcode: '8901007002', name_en: 'Lemon Dishwash Gel 500ml', name_ta: 'பாத்திரம் கழுவும் திரவம் 500மி.லி', sell: 'piece', stock: 'piece', ratio: 1, cost: 76, price: 102, mrp: 115, min: 6, init: 28, dec: false, feat: false, aliases: ['Dishwash', 'Vim', 'Paathiram Soap', 'பாத்திரம் கழுவும் திரவம்'] },
  { slug: 'floor-cleaner-1l', cat: 'cat-household', sku: 'HSE-003', barcode: '8901007003', name_en: 'Pine Disinfectant Floor Cleaner 1L', name_ta: 'தரை சுத்தம் செய்யும் திரவம் 1L', sell: 'piece', stock: 'piece', ratio: 1, cost: 85, price: 115, mrp: 135, min: 6, init: 24, dec: false, feat: false, aliases: ['Floor Cleaner', 'Lizol', 'Phenyle', 'தரை சுத்தம்'] },
];

export async function seedInitialStoreData(actorUid?: string): Promise<{ createdProducts: number }> {
  const db = requireDb();
  const existing = await getDocs(query(collection(db, 'products'), limit(1)));
  if (!existing.empty) {
    return { createdProducts: 0 };
  }

  const now = new Date().toISOString();
  const batch = writeBatch(db);

  // 1. Store settings
  batch.set(doc(db, 'store_settings', 'main'), DEFAULT_STORE_SETTINGS, { merge: true });

  // 2. Sequential counters
  batch.set(doc(db, 'counters', 'invoice'), { seq: 1000 }, { merge: true });
  batch.set(doc(db, 'counters', 'order'), { seq: 5000 }, { merge: true });
  batch.set(doc(db, 'counters', 'purchase'), { seq: 2000 }, { merge: true });
  batch.set(doc(db, 'counters', 'return'), { seq: 3000 }, { merge: true });

  // 3. Units
  for (const unit of DEFAULT_UNITS) {
    batch.set(doc(db, 'product_units', unit.id), unit);
  }

  // 4. Categories
  for (const cat of SEED_CATEGORIES) {
    batch.set(doc(db, 'categories', cat.id), {
      ...cat,
      image_url: null,
      is_active: true,
      show_on_storefront: true,
      created_at: now,
    });
  }

  // 5. Sivakasi Delivery Areas
  for (const area of SEED_DELIVERY_AREAS) {
    batch.set(doc(db, 'delivery_areas', area.id), { ...area, created_at: now });
  }

  // 6. Coupons
  batch.set(doc(db, 'coupons', 'PANDIAN25'), {
    code: 'PANDIAN25',
    description: '₹25 off on Sivakasi home orders above ₹400',
    discount_type: 'fixed',
    discount_value: 25,
    min_order_amount: 400,
    max_discount_amount: 25,
    valid_from: null,
    valid_until: null,
    usage_limit: null,
    used_count: 0,
    is_active: true,
  });
  batch.set(doc(db, 'coupons', 'FRESH5'), {
    code: 'FRESH5',
    description: '5% savings on orders above ₹750 (up to ₹60)',
    discount_type: 'percentage',
    discount_value: 5,
    min_order_amount: 750,
    max_discount_amount: 60,
    valid_from: null,
    valid_until: null,
    usage_limit: null,
    used_count: 0,
    is_active: true,
  });

  // 7. Suppliers
  batch.set(doc(db, 'suppliers', 'sup-veg-mandi'), {
    name: 'Sivakasi Daily Veg Mandi',
    contact_person: 'Muruganandam',
    phone: '9842111222',
    email: '',
    address: 'Vegetable Market Road, Sivakasi',
    gst_number: '',
    notes: 'Morning 5 AM fresh vegetable supply',
    is_active: true,
    created_at: now,
  });
  batch.set(doc(db, 'suppliers', 'sup-virudhunagar-grains'), {
    name: 'Virudhunagar Grains & Dal Co.',
    contact_person: 'Senthil Nathan',
    phone: '9842333444',
    email: '',
    address: 'Main Bazaar, Virudhunagar',
    gst_number: '',
    notes: 'Wholesale rice, pulses, and cooking oils',
    is_active: true,
    created_at: now,
  });

  const catLookup = Object.fromEntries(SEED_CATEGORIES.map((c) => [c.id, c]));
  const unitLookup = Object.fromEntries(DEFAULT_UNITS.map((u) => [u.code, u]));

  // 8. Products, private purchase costs, and opening ledger
  for (const item of SEED_PRODUCTS) {
    const prodId = `prod-${item.slug}`;
    const cat = catLookup[item.cat];
    const sellU = unitLookup[item.sell as keyof typeof unitLookup];
    batch.set(doc(db, 'products', prodId), {
      category_id: item.cat,
      category_name_en: cat.name_en,
      category_name_ta: cat.name_ta,
      sku: item.sku,
      barcode: item.barcode,
      name_en: item.name_en,
      name_ta: item.name_ta,
      slug: item.slug,
      description_en: '',
      description_ta: '',
      selling_unit_id: item.sell,
      selling_unit_code: item.sell,
      selling_unit_name_en: sellU.name_en,
      selling_unit_name_ta: sellU.name_ta,
      stock_unit_id: item.stock,
      stock_unit_code: item.stock,
      unit_conversion_ratio: item.ratio,
      mrp: item.mrp,
      selling_price: item.price,
      min_stock_level: item.min,
      physical_stock: item.init,
      reserved_stock: 0,
      available_stock: item.init,
      image_url: null,
      is_active: true,
      is_visible_online: true,
      is_featured: item.feat,
      allow_decimal_qty: item.dec,
      track_inventory: true,
      tax_rate: 0,
      aliases: item.aliases,
      soft_deleted_at: null,
      created_at: now,
      updated_at: now,
    });

    batch.set(doc(db, 'product_costs', prodId), {
      purchase_price: item.cost,
      updated_by: actorUid ?? null,
      updated_at: now,
    });

    batch.set(doc(db, 'inventory_transactions', `tx-open-${prodId}`), {
      product_id: prodId,
      product_name_en: item.name_en,
      product_name_ta: item.name_ta,
      stock_unit_code: item.stock,
      transaction_type: 'opening',
      quantity_change: item.init,
      stock_before: 0,
      stock_after: item.init,
      reserved_before: 0,
      reserved_after: 0,
      unit_cost: item.cost,
      reference_type: 'seed',
      reference_id: null,
      reason: 'Initial opening stock',
      created_by: actorUid ?? null,
      created_by_name: 'Initial Setup',
      created_at: now,
    });
  }

  await batch.commit();
  return { createdProducts: SEED_PRODUCTS.length };
}
