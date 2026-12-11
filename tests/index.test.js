const axios = require('axios')

const BACKEND_URL = 'http://localhost:3000';

describe ("Authentication", () => {
  test('User can do signup', async() => {
      const username = "rishit" + Math.random();
      const password = "12345";

      const response = await  axios.post(`${BACKEND_URL}/api/v1/signup`, {
        username, 
        password,
        type: "admin"
      })
      
      expect (response.statusCode).toBe(200);

      const updatedResponse = await  axios.post(`${BACKEND_URL}/api/v1/signup`, {
        username, 
        password,
        type: "admin"
      })

      expect(updatedResponse.statusCode).toBe(400);


  });


  test('Signup request fails if the username is empty', async() => {
    const username = "rishit" + Math.random();
    const password = "12345";

    const response = await axios.post(`${BACKEND_URL}/api/v1/signup`, {
      password,
    })

    expect (response.statusCode).toBe(400);
  })

  test('Signin suceeds if the username and passoword are correct', async() => {
    const username = "rishit" + Math.random();
    const password = "12345";

    const response = await axios.post(BACKEND_URL + "/api/v1/signin", {
      username,
      password
    })

    expect(response.statusCode).toBe(200);
    expect(response.data.token).toBeDefined()
  })

  test('Signin fails if the username and password are incorrect', async() => {
    const username = "rishit" + Math.random();
    const password = "12345";

    await axios.post(`${BACKEND_URL}/api/v1/signup`, {
      username, 
      password
    })

    const response = await axios.post(`${BACKEND_URL}/api/v1/signin`, {
      username : 'Wrong username',
      password: 'wrong password'
    })

    expect (response.statusCode).toBe(400);
  })
})


describe('User metadata endpoints', () => {
  let myToken = "";
  let avatarId = "";

  beforeAll(async () => {
    const username = 'rishit' + Math.random();
    const password = "12345";

    await axios.post(`${BACKEND_URL}/api/v1/signup`, {
      username,
      password,
      type: "admin"
    });

    const response = await axios.post(`${BACKEND_URL}/api/v1/signin`, {
      username,
      password
    });

    myToken = response.data.token;

    const avatarResponse = await axios.post(
      `${BACKEND_URL}/api/v1/admin/avatar`,
      {
        "imageUrl" : "something",
        "name" : "john"
      },
      {
        headers: {
          authorization: `Bearer ${myToken}`
        }
      }
    );

    avatarId = avatarResponse.data.avatarId;
  });

  test("User can't update their metadata with a wrong avatarId", async () => {
    const response = await axios.post(
      `${BACKEND_URL}/api/v1/user/metadata`,
      {
        avatarId: "randomId123"
      },
      {
        headers: {
          authorization: `Bearer ${myToken}`
        }
      }
    );

    expect(response.status).toBe(400);
  });

  test("User can create the metadata with the right avatarId", async () => {
    const response = await axios.post(
      `${BACKEND_URL}/api/v1/user/metadata`,
      {
        avatarId: avatarId
      },
      {
        headers: {
          authorization: `Bearer ${myToken}`
        }
      }
    );

    expect(response.status).toBe(200);

    test("User is not able to update if the auth header is not present", async() => {
      const response = await axios.post(`${BACKEND_URL}/api/v1/user/metadata`, {
        avatarId
      })

      expect(response.status).toBe(403);
    })

  
  });
});


describe("User avatar information", () => {
   beforeAll(async () => {
    const username = 'rishit' + Math.random();
    const password = "12345";
    let userId = "";

    const signupResponse = await axios.post(`${BACKEND_URL}/api/v1/signup`, {
      username,
      password,
      type: "admin" 
    });

    userId = signupResponse.data.userId;

    const response = await axios.post(`${BACKEND_URL}/api/v1/signin`, {
      username,
      password
    });

    myToken = response.data.token;

    const avatarResponse = await axios.post(
      `${BACKEND_URL}/api/v1/admin/avatar`,
      {
        "imageUrl" : "something",
        "name" : "john"
      },
      {
        headers: {
          authorization: `Bearer ${myToken}`
        }
      }
    );

    avatarId = avatarResponse.data.avatarId;
  });

  test("Get back avatar information for user", async() => {
    const avatarInfo = await axios.get(`${BACKEND_URL}/api/v1/user/metadata/ids=[${userId}]`);

    expect (avatarInfo.data.avatars.length).toBe(1);
    expect(avatarInfo.data.avatars[0].userId).toBe(userId);
  })

  test("Available avatars lists the recently created avatars", async() => {
    const response = await axios.get(`${BACKEND_URL}/api/v1/avatars`);
    expect (response.data.avatars.length).not.toBe(0);
    
    const currentAvatar = response.data.avatars.find(x => x.id == avatarId);
    expect(currentAvatar).toBeDefined();
  })
})




describe("Space Information", () => {
  let mapId;
  let element1Id;
  let element2Id;
  let adminToken;
  let adminId;

  let userToken;
  let userId;

  beforeAll(async () => {
    const adminUsername = "rishitAdmin" + Math.random();
    const userUsername = "rishitUser" + Math.random();
    const password = "12345";


    // admin signup and signin
    const adminSignupResponse = await axios.post(
      `${BACKEND_URL}/api/v1/signup`,
      {
        username: adminUsername,
        password,
        type: "admin"
      }
    );

    adminId = adminSignupResponse.data.id;

    const adminSigninResponse = await axios.post(
      `${BACKEND_URL}/api/v1/signin`,
      {
        username: adminUsername,
        password
      }
    );

    adminToken = adminSigninResponse.data.token;


    // user signup and userToken
    const userSignupResponse = await axios.post(
      `${BACKEND_URL}/api/v1/signup`,
      {
        username: userUsername,
        password,
        type: "user"
      }
    );

    userId = userSignupResponse.data.id;

    const userSigninResponse = await axios.post(
      `${BACKEND_URL}/api/v1/signin`,
      {
        username: userUsername,
        password
      }
    );

    userToken = userSigninResponse.data.token;


    // create element 1
    const element1Response = await axios.post(
      `${BACKEND_URL}/api/v1/admin/element`,
      {
        imageUrl: "something",
        width: 1,
        height: 1,
        static: true
      },
      {
        headers: {
          authorization: `Bearer ${adminToken}`
        }
      }
    );

    element1Id = element1Response.data.id;


    // create element 2
    const element2Response = await axios.post(
      `${BACKEND_URL}/api/v1/admin/element`,
      {
        imageUrl: "something",
        width: 1,
        height: 1,
        static: true
      },
      {
        headers: {
          authorization: `Bearer ${adminToken}`
        }
      }
    );

    element2Id = element2Response.data.id;


    // create map
    const mapResponse = await axios.post(
      `${BACKEND_URL}/api/v1/admin/map`,
      {
        thumbnail: "some_thumbnail.png",
        dimensions: "100x200",
        defaultElements: [
          {
            elementId: element1Id,
            x: 20,
            y: 20
          },
          {
            elementId: element1Id,
            x: 18,
            y: 20
          },
          {
            elementId: element2Id,
            x: 19,
            y: 20
          }
        ]
      },
      {
        headers: {
          authorization: `Bearer ${adminToken}`
        }
      }
    );

    mapId = mapResponse.data.id;
  });


  test("User is able to create a space", async () => {
    const response = await axios.post(
      `${BACKEND_URL}/api/v1/space`,
      {
        name: "Test",
        dimensions: "100x200",
        mapId: mapId
      },
      {
        headers: {
          authorization: `Bearer ${userToken}`
        }
      }
    );

    expect(response.data.spaceId).toBeDefined();
  });


  test("should create a map successfully", () => {
    expect(mapId).toBeDefined();
    expect(element1Id).toBeDefined();
    expect(element2Id).toBeDefined();
    expect(adminId).toBeDefined();
  });


  test("User is not able to create a space without a mapId and dimensions", async () => {
    try {
      await axios.post(
        `${BACKEND_URL}/api/v1/space`,
        {
          name: "Test"
        },
        {
          headers: {
            authorization: `Bearer ${userToken}`
          }
        }
      );
    } catch (error) {
      expect(error.response.status).toBe(400);
    }
  });


  test("User is not able to delete a space", async () => {
    const spaceResponse = await axios.post(
      `${BACKEND_URL}/api/v1/space`,
      {
        name: "Test",
        dimensions: "100x200",
        mapId: mapId
      },
      {
        headers: {
          authorization: `Bearer ${userToken}`
        }
      }
    );

    try {
      await axios.delete(
        `${BACKEND_URL}/api/v1/space/${spaceResponse.data.spaceId}`,
        {
          headers: {
            authorization: `Bearer ${userToken}`
          }
        }
      );
    } catch (error) {
      expect(error.response.status).toBe(403);
    }
  });


  test("User is able to delete a space", async () => {
    const response = await axios.post(
      `${BACKEND_URL}/api/v1/space`,
      {
        name: "Test",
        dimensions: "100x200",
        mapId: mapId
      },
      {
        headers: {
          authorization: `Bearer ${userToken}`
        }
      }
    );

    const deleteResponse = await axios.delete(
      `${BACKEND_URL}/api/v1/space/${response.data.spaceId}`,
      {
        headers: {
          authorization: `Bearer ${adminToken}`
        }
      }
    );

    expect(deleteResponse.status).toBe(200);
  });
});
