const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require ('crypto');
const User = require('../models/User.js');


router.post('/user', async(req, res) => {
    try{
        const guest_id = crypto.randomUUID();

        const guestName = "Guest" + Math.floor(1000 + Math.random() * 9000);

        const token = jwt.sign({
            guest_id,
            username : guestName,
            type: "guest"
        },
            process.env.JWT_SECRET_KEY,
            {
                expiresIn: '24h'    
            }
        );

        return res.status(200).json(
            {
                "message" : "Welcome guest",
                token,
                user: {
                    guest_id,
                    username: guestName,
                    type: "guest"
                }
            }
        );
    }
    catch(err){
        console.log('Guest entry problem. Check server/routes/userLogin.js');
        return res.status(400).json({"message" : "Guest login error"});
    }
})




router.post('/signup', async (req, res) => {
    try{
        const {username, email, password, confirmPassword} = req.body;

        if (!username || !email || !password || !confirmPassword) return res.status(400).json({"message" : "Pls fill all details"});

        if (password !== confirmPassword){
            return res.status(400).json({"message" : "Password didnt match!"});
        }

        let pass_len = confirmPassword.length;

        if (pass_len < 5){
            return res.status(400).json({"message" : "Password length should be min. of 5 chars"});
        }

        const prevUser = await User.findOne({email});

        if (prevUser){
            return res.status(400).json({"message" : "you are our old user. Pls login directly..."})
        }

        const salt = await bcrypt.genSalt(10);

        const hashed_password = await bcrypt.hash(password, salt);

        const make_new_user = await User.create({
            username, email,
            password : hashed_password
        });

        return res.status(201).json({
            "message" : "Registration successfull",
            user:{
                _id : make_new_user.id,
                username : make_new_user.username
            }
        })
    }
    catch(err){
        console.log("Error in registration, check server/routes/userLogin.js");
        return res.status(500).json({message: 'Error during registration'});
    }
})


router.post('/signin', async(req, res) => {
    try{
        const {email, password} = req.body;

        if (!email || !password){
            return res.status(400).json({"message" : "Pls enter all values"});
        }

        const user = await User.findOne({email});

        if (!user){
            console.log("User does not exists");
            return res.status(400).json({message : "User not found"});
        }

        const matched = await bcrypt.compare(password, user.password);

        if (!matched){
            return res.status(401).json({message : "password given is invalid"});
        }

        const payload = { _id : user._id, email: user.email, type : "user" };

        const token = jwt.sign(payload, process.env.JWT_SECRET_KEY, { expiresIn: '10d'} );

        return res.status(200).json(
            {
                message: "Login success",
                token,
                user: {
                    _id : user._id,
                    email : user.email,
                    username: user.username
                }
            }
        );
    }
    catch(err){
        console.log("Error in login, check server/routes/userLogin.js");
        return res.status(400).json({"message" : "Error during login"});
    }
});

module.exports = router;