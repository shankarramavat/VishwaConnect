const LOCATION_TREE = {
  Maharashtra: [
    "Pune",
    "Mumbai",
    "Nagpur",
    "Nashik",
    "Thane",
    "Chhatrapati Sambhajinagar",
    "Kolhapur",
    "Satara",
    "Solapur",
    "Amravati",
  ],
  Karnataka: ["Bengaluru", "Mysuru", "Mangaluru", "Hubballi-Dharwad", "Belagavi"],
  "Delhi NCR": ["New Delhi", "Noida", "Gurugram", "Ghaziabad", "Faridabad"],
  Telangana: ["Hyderabad", "Warangal", "Nizamabad", "Karimnagar"],
  "Tamil Nadu": ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Vellore"],
  Gujarat: ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Gandhinagar"],
  "Uttar Pradesh": ["Lucknow", "Kanpur", "Varanasi", "Prayagraj", "Agra"],
  "West Bengal": ["Kolkata", "Howrah", "Durgapur", "Siliguri"],
  Rajasthan: ["Jaipur", "Udaipur", "Jodhpur", "Kota"],
  "Madhya Pradesh": ["Indore", "Bhopal", "Jabalpur", "Gwalior"],
  "United States": ["New York", "San Francisco", "Seattle", "Austin", "Boston", "Chicago"],
  "United Kingdom": ["London", "Manchester", "Edinburgh", "Birmingham"],
  Canada: ["Toronto", "Vancouver", "Montreal", "Waterloo", "Ottawa"],
  Germany: ["Berlin", "Munich", "Hamburg", "Frankfurt", "Aachen"],
  Singapore: ["Singapore"],
  Australia: ["Sydney", "Melbourne", "Brisbane", "Perth"],
};

const STATES_LIST = Object.keys(LOCATION_TREE);

module.exports = {
  LOCATION_TREE,
  STATES_LIST,
};
