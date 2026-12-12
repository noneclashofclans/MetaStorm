require('dotenv').config();

const express = require('express');
const app = express();
const cors = require('cors');
const mongoose = require('mongoose');

const loginRoutes = require('./routes/userLogin');
const PORT = 7000;

app.use(cors({ origin: 'http://localhost:5173', credentials: true }));
app.use(express.json());
app.use(express.urlencoded({extended: true}));

app.get('/', (req, res) => {
    res.send('Welcome to the MetaStorm server..');
});

app.use('/api', loginRoutes);


async function start(){
    const uri = process.env.MONGO_URI;

    if (!uri){
        console.error('MONGO_URI is missing');
        process.exit(1);
    }

    try{
        await mongoose.connect(uri);
        console.log('MongoDB connected');
    }
    catch(err){
        console.error('MongoDb connection failed', err.message);
        process.exit(1);
    }
}

app.listen(PORT, () => {
    console.log(`Server running on PORT: ${PORT}`);
});

start();