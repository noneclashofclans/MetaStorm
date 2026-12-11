require('dotenv').config();

const express = require('express');
const app = express();

const PORT = 7000;

app.use(express.json());
app.use(express.urlencoded({extended: true}));

app.get('/', (req, res) => {
    res.send('Welcome to the MetaStorm server..');
});

app.listen(PORT, '127.0.0.1', () => {
    console.log(`Server running on PORT: ${PORT}`);
});
