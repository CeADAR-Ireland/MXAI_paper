import axiosInstance from "./axiosInstance";

const userApi = {
  checkIfUserIsPremium: async () => {
    const response = await axiosInstance.get(`/v0/user/premium/status`);
    return response.data;
  },
};

export default userApi;
