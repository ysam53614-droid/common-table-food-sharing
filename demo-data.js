function pickupIn(hours) {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

window.COMMON_TABLE_DEMO_DATA = {
  cities: [
    { name: "Mumbai", latitude: 19.076, longitude: 72.8777 },
    { name: "Bengaluru", latitude: 12.9716, longitude: 77.5946 },
    { name: "Delhi", latitude: 28.6139, longitude: 77.209 },
    { name: "Hyderabad", latitude: 17.385, longitude: 78.4867 },
    { name: "Chennai", latitude: 13.0827, longitude: 80.2707 },
    { name: "Kolkata", latitude: 22.5726, longitude: 88.3639 }
  ],
  donations: [
    {
      id: "demo-1",
      title: "Market-fresh vegetable boxes",
      category: "Produce",
      donor: "Aamchi Kitchen",
      donorType: "Restaurant",
      quantity: "12 boxes · serves 36",
      location: "Dadar West",
      city: "Mumbai",
      latitude: 19.076,
      longitude: 72.8777,
      pickup: pickupIn(4),
      description: "Example listing: seasonal vegetables packed and ready to share.",
      image: "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=900&q=80",
      status: "available"
    },
    {
      id: "demo-2",
      title: "Fresh sourdough & buns",
      category: "Bakery",
      donor: "The Good Grain",
      donorType: "Bakery",
      quantity: "24 loaves and buns",
      location: "Indiranagar",
      city: "Bengaluru",
      latitude: 12.9716,
      longitude: 77.5946,
      pickup: pickupIn(6),
      description: "Example listing: freshly baked bread and buns from today's service.",
      image: "https://images.unsplash.com/photo-1585478259715-876acc5be8eb?auto=format&fit=crop&w=900&q=80",
      status: "available"
    },
    {
      id: "demo-3",
      title: "Warm lunch meal boxes",
      category: "Prepared",
      donor: "Seva Community Cafe",
      donorType: "Restaurant",
      quantity: "20 meals · serves 20",
      location: "Lajpat Nagar",
      city: "Delhi",
      latitude: 28.6139,
      longitude: 77.209,
      pickup: pickupIn(3),
      description: "Example listing: vegetable curry, rice, and dal packed for pickup.",
      image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80",
      status: "available"
    },
    {
      id: "demo-4",
      title: "Breakfast fruit baskets",
      category: "Produce",
      donor: "Marigold Hotel",
      donorType: "Hotel",
      quantity: "8 baskets · serves 24",
      location: "Banjara Hills",
      city: "Hyderabad",
      latitude: 17.385,
      longitude: 78.4867,
      pickup: pickupIn(5),
      description: "Example listing: fresh fruit stored in a cool room.",
      image: "https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&w=900&q=80",
      status: "available"
    },
    {
      id: "demo-5",
      title: "Hearty vegetable soup",
      category: "Prepared",
      donor: "Little Leaf Canteen",
      donorType: "Restaurant",
      quantity: "16 portions",
      location: "T. Nagar",
      city: "Chennai",
      latitude: 13.0827,
      longitude: 80.2707,
      pickup: pickupIn(7),
      description: "Example listing: lentil soup with seasonal vegetables.",
      image: "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&q=80",
      status: "available"
    },
    {
      id: "demo-6",
      title: "Yogurt & breakfast sets",
      category: "Dairy",
      donor: "Morrow House",
      donorType: "Hotel",
      quantity: "14 sealed sets",
      location: "Park Street",
      city: "Kolkata",
      latitude: 22.5726,
      longitude: 88.3639,
      pickup: pickupIn(8),
      description: "Example listing: sealed yogurt cups and granola, kept refrigerated.",
      image: "https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=900&q=80",
      status: "available"
    }
  ]
};
