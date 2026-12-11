const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User.js');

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
            res.status(400).json({"message" : "you are our old user. Pls login directly..."})
        }

        const salt = await bcrypt.genSalt(10);

        const hashed_password = await bcrypt.hash(password, salt);

        const make_new_user = await User.create({
            username, email,
            password : hashed_password
        });

        res.status(201).json({
            "message" : "Registration successfull",
            user:{
                _id : make_new_user.id,
                username : make_new_user.username,
                password : make_new_user.password
            }
        })
    }
    catch(err){
        console.log("Error in registration, check server/routes/userLogin.js");
        res.status(500).json({message: 'Error during registration'});
    }
})


router.post('/signin', async(req, res) => {
    try{
        const {email, password} = req.body;

        if (!email || !password){
            res.status(400).json({"message" : "Pls enter all values"});
        }

        const user = await User.findOne({email});

        if (!user){
            console.log("User does not exists");
            res.status(400).json({message : "User not found"});
        }

        const matched = await bcrypt.compare(password, user.password);

        if (!matched){
            return res.status(401).json({message : "password given is invalid"});
        }

        const payload = { _id : user._id };

        const token = jwt.sign(payload, process.env.JWT_SECRET_KEY, { expiresIn: '10d'} );

        res.status(200).json(
            {
                message: "Login success",
                token,
                user: {
                    _id : user._id,
                    email : user.email,
                    password : user.password
                }
            }
        );
    }
    catch(err){
        console.log("Error in login, check server/routes/userLogin.js");
        res.status(400).json({"message" : "Error during login"});
    }
});

module.exports = router;