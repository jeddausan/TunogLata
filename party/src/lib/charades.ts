export { shuffle } from './random'

export const secondsLeft = (end: number, now: number) => Math.max(0, Math.ceil((end - now) / 1000))

export const DECKS: Record<string, string[]> = {
  'Christmas and New Year': ['Santa Claus', 'Wrapping a gift', 'Christmas tree', 'Snowman', 'Fireworks', 'Caroling', 'Reindeer', 'Star lantern', 'Opening a present', 'Family photo', 'Countdown', 'Jumping at midnight', 'Banging pots', 'Party horn', 'Candy cane', 'Elf', 'Bell ringing', 'Making a wish'],
  Animals: ['Elephant', 'Monkey', 'Frog', 'Chicken', 'Crocodile', 'Penguin', 'Butterfly', 'Kangaroo', 'Snake', 'Cat', 'Carabao', 'Shark', 'Crab', 'Giraffe', 'Bee', 'Duck', 'Gorilla', 'Turtle'],
  Actions: ['Brushing teeth', 'Riding a bike', 'Taking a selfie', 'Cooking', 'Fishing', 'Swimming', 'Driving a jeepney', 'Washing clothes', 'Playing guitar', 'Sneezing', 'Blowing a balloon', 'Climbing a tree', 'Karaoke singing', 'Sweeping', 'Dancing', 'Sleepwalking', 'Crossing the street', 'Flying a kite'],
  Food: ['Spaghetti', 'Ice cream', 'Roast pig', 'Fruit salad', 'Mango', 'Watermelon', 'Popcorn', 'Sticky rice', 'Barbecue', 'Noodles', 'Banana', 'Cake', 'Hot chocolate', 'Lemon', 'Corn on the cob', 'Chili pepper', 'Coconut', 'Ham'],
}
